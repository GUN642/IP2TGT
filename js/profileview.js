// Seitenansicht (Höhenprofil) des Anflugs: Gelände, Hindernisse nach Art, geplanter Flugweg
// und aktuelle Position des gewählten Luftfahrzeugs. Statischer Teil wird zwischengespeichert,
// pro Bild wird nur die Position neu gezeichnet.

const FT = 0.3048;
const COL_DARK = {
  ground: "rgba(150,120,80,0.55)",
  groundLine: "#c8a56a",
  bld: "#a9b4c2",
  tree: "#3fbf5a",
  mast: "#ff5c5c",
  wire: "#ff9f43",
  path: "#42e3a0",
  ip: "#ffb347",
  lz: "#ff5c7a",
  grid: "rgba(255,255,255,0.08)",
  text: "rgba(230,237,243,0.75)",
};
// Farben auf weißem Grund (Briefing-PDF)
const COL_LIGHT = {
  ...COL_DARK,
  ground: "rgba(150,120,80,0.35)",
  groundLine: "#8a6a35",
  bld: "#7d8a99",
  tree: "#2f9e4f",
  mast: "#d7263d",
  wire: "#e07b1a",
  path: "#0b7a4b",
  ip: "#c97a00",
  lz: "#d7263d",
  grid: "rgba(0,0,0,0.12)",
  text: "#333",
};
const SIGHT = { on: "#2fbf71", off: "#e5484d" };
const KINDS = [
  ["bld", "Gebäude"],
  ["tree", "Bäume/Wald"],
  ["mast", "Masten/Türme"],
  ["wire", "Leitungen"],
];

function niceStep(range, n) {
  const raw = range / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

export class ProfileView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.key = "";
    this.base = null;
  }

  /** ac: Fleet-Eintrag (prof, traj, leg, gTGT), opt: { unit: {f, lbl}, N (Geoidundulation), sIP, D } */
  setData(ac, opt) {
    this.ac = ac;
    this.opt = opt;
    this.key = "";
  }

  _layout() {
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return null;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  }

  /** Statischen Teil in ein Offscreen-Canvas zeichnen */
  _build(L) {
    const off = document.createElement("canvas");
    off.width = this.canvas.width;
    off.height = this.canvas.height;
    const g = off.getContext("2d");
    g.scale(L.dpr, L.dpr);
    this.map = paintProfile(g, this.ac, this.opt, L.w, L.h);
    this.base = off;
  }

  /** Zeichnen; st = aktueller Flugzustand des gewählten Luftfahrzeugs (oder null) */
  draw(st) {
    if (!this.ac) return;
    const L = this._layout();
    if (!L) return;
    const key = `${this.canvas.width}x${this.canvas.height}|${this.ac.leg.i}|${this.opt.unit?.lbl}`;
    if (key !== this.key || !this.base) {
      this._build(L);
      this.key = key;
    }
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.drawImage(this.base, 0, 0);
    if (!st) return;
    g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    const { X, Y, m, ph } = this.map;
    const x = X(Math.min(st.s, this.map.sMax)),
      y = Y(st.alt);
    g.strokeStyle = "rgba(255,255,255,0.35)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, m.t);
    g.lineTo(x, m.t + ph);
    g.stroke();
    // Luftfahrzeug: Dreieck in Flugrichtung
    g.fillStyle = "#fff";
    g.strokeStyle = "#000";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x + 7, y);
    g.lineTo(x - 5, y - 5);
    g.lineTo(x - 5, y + 5);
    g.closePath();
    g.stroke();
    g.fill();
  }
}

/**
 * Gelände, Hindernisse, Flugweg, Sichtbarkeit der LZ und Achsen zeichnen (w × h, Ursprung 0/0).
 * opt wie setData, zusätzlich: light (weißer Grund), fs (Schriftgröße), k (Linienstärke)
 */
export function paintProfile(g, ac, opt, w, h) {
    const COL = opt.light ? COL_LIGHT : COL_DARK;
    const fs = opt.fs || 10,
      lk = opt.k || 1;
    const font = (wt) => `${wt} ${fs}px "JetBrains Mono", monospace`;
    const P = ac.prof;
    const N = opt.N || 0;
    const n = P.s.length;
    const sMax = P.s[n - 1];
    // Flugweg aus der Trajektorie (Strecke s, Höhe)
    const path = [];
    const tr = ac.traj;
    for (let t = 0; t <= tr.total; t += 0.5) {
      const st = tr.sample(t, ac.gTGT0 ?? ac.gTGT);
      path.push([st.s, st.alt]);
    }
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < n; i++) {
      lo = Math.min(lo, P.g[i]);
      hi = Math.max(hi, P.g[i]);
      for (const [k] of KINDS) {
        const v = P.k[k]?.[i];
        if (v != null && isFinite(v)) hi = Math.max(hi, v);
      }
    }
    for (const [, a] of path) hi = Math.max(hi, a);
    const pad = Math.max(15, (hi - lo) * 0.12);
    lo -= pad * 0.6;
    hi += pad;
    const m = { l: 4.6 * fs, r: fs, t: 0.8 * fs, b: 1.8 * fs + 6 * lk };
    const pw = w - m.l - m.r,
      ph = h - m.t - m.b;
    const X = (s) => m.l + (s / sMax) * pw;
    const Y = (a) => m.t + (1 - (a - lo) / (hi - lo)) * ph;
    g.save();
    g.font = font(600);
    g.textBaseline = "middle";

    // Höhenraster (ft MSL)
    const loFt = (lo - N) / FT,
      hiFt = (hi - N) / FT;
    const stepFt = niceStep(hiFt - loFt, 4);
    g.strokeStyle = COL.grid;
    g.fillStyle = COL.text;
    g.lineWidth = lk;
    g.textAlign = "right";
    for (let f = Math.ceil(loFt / stepFt) * stepFt; f <= hiFt; f += stepFt) {
      const y = Y(f * FT + N);
      g.beginPath();
      g.moveTo(m.l, y);
      g.lineTo(w - m.r, y);
      g.stroke();
      g.fillText(`${Math.round(f)}`, m.l - 0.4 * fs, y);
    }
    g.save();
    g.translate(0.9 * fs, m.t + ph / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = "center";
    g.fillText("ft MSL", 0, 0);
    g.restore();
    // Entfernung (vom Start), Einheit wie im Panel
    const u = opt.unit || { f: 1852, lbl: "NM" };
    const stepU = niceStep(sMax / u.f, 6);
    g.textAlign = "center";
    for (let d = 0; d * u.f <= sMax + 1; d += stepU) {
      const x = X(d * u.f);
      g.beginPath();
      g.moveTo(x, m.t);
      g.lineTo(x, m.t + ph);
      g.stroke();
      g.fillText(`${+d.toFixed(2)}`, x, h - 0.8 * fs);
    }
    g.textAlign = "right";
    g.fillText(u.lbl, w - m.r, h - 0.8 * fs);

    // Gelände
    g.beginPath();
    g.moveTo(X(0), Y(lo));
    for (let i = 0; i < n; i++) g.lineTo(X(P.s[i]), Y(P.g[i]));
    g.lineTo(X(sMax), Y(lo));
    g.closePath();
    g.fillStyle = COL.ground;
    g.fill();
    g.beginPath();
    for (let i = 0; i < n; i++) (i ? g.lineTo : g.moveTo).call(g, X(P.s[i]), Y(P.g[i]));
    g.strokeStyle = COL.groundLine;
    g.lineWidth = 1.2 * lk;
    g.stroke();

    // Hindernisse: Säulen vom Boden bis zur Oberkante (Breite = Abtastabstand, mind. 1,5 px)
    const ds = n > 1 ? P.s[1] - P.s[0] : 30;
    const bw = Math.max(1.5 * lk, (ds / sMax) * pw);
    for (const [k] of KINDS) {
      const arr = P.k[k];
      if (!arr) continue;
      g.fillStyle = COL[k];
      for (let i = 0; i < n; i++) {
        const top = arr[i];
        if (top == null || !isFinite(top) || top < P.g[i] + 1) continue;
        const x = X(P.s[i]);
        if (k === "wire") {
          // Leitung: dünne Linie mit Punkt an der Oberkante
          g.fillRect(x - 0.6 * lk, Y(top), 1.2 * lk, Y(P.g[i]) - Y(top));
          g.beginPath();
          g.arc(x, Y(top), 2.2 * lk, 0, 2 * Math.PI);
          g.fill();
        } else if (k === "mast") g.fillRect(x - lk, Y(top), 2 * lk, Y(P.g[i]) - Y(top));
        else g.fillRect(x - bw / 2, Y(top), bw, Y(P.g[i]) - Y(top));
      }
    }

    // IP und LZ
    const mark = (s, col, lbl, dy = 0) => {
      const x = X(s);
      g.strokeStyle = col;
      g.setLineDash([4, 4]);
      g.lineWidth = lk;
      g.beginPath();
      g.moveTo(x, m.t + 1.3 * fs + dy); // unter der Beschriftung beginnen
      g.lineTo(x, m.t + ph);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = col;
      g.textAlign = "center";
      g.font = font(800);
      g.fillText(lbl, Math.min(Math.max(x, m.l + 1.2 * fs), w - m.r - 1.2 * fs), m.t + 0.6 * fs + dy);
    };
    if (opt.sIP > 0) mark(opt.sIP, COL.ip, "IP");
    mark(opt.D, COL.lz, "LZ");

    // geplanter Flugweg
    g.strokeStyle = COL.path;
    g.lineWidth = 1.8 * lk;
    g.beginPath();
    let first = true;
    for (const [s, a] of path) {
      if (first) g.moveTo(X(s), Y(a));
      else g.lineTo(X(s), Y(a));
      first = false;
    }
    g.stroke();

    // Sicht auf die LZ aus dem Cockpit: Balken unter dem Profil (grün = sichtbar, rot = verdeckt)
    if (ac.vis?.segs?.length) {
      const y0 = m.t + ph + 1.5 * lk;
      for (const sg of ac.vis.segs) {
        g.fillStyle = sg.vis ? SIGHT.on : SIGHT.off;
        g.fillRect(X(sg.s0), y0, Math.max(1, X(sg.s1) - X(sg.s0)), 4 * lk);
      }
      if (ac.vis.from && !ac.vis.always) mark(ac.vis.from.s, opt.light ? "#0b7a4b" : SIGHT.on, "SICHT", 1.2 * fs);
    }
    g.restore();
    return { X, Y, lo, hi, sMax, m, pw, ph };
}


export const PROFILE_LEGEND = KINDS.map(([k, l]) => [COL_DARK[k], l]);
export const PROFILE_LEGEND_LIGHT = KINDS.map(([k, l]) => [COL_LIGHT[k], l]);
export const SIGHT_COLORS = SIGHT;
