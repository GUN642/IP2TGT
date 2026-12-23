// Briefing-Paket: Übersicht, Approach Plates und LZ-Blätter als Seiten (Canvas, weißer Grund, A4 quer).

import { assessLz, drawRose, LZ_COLORS_LEVEL } from "./lzcheck.js?v=45";
import { paintProfile, PROFILE_LEGEND_LIGHT, SIGHT_COLORS } from "./profileview.js?v=45";

export const PAGE_W = 2000;
export const PAGE_H = 1400;
const M = 60; // Rand
const INK = "#141a20",
  GREY = "#5b6672",
  LINE = "#c9d0d7";
const font = (s, w = 600) => `${w} ${s}px Inter, Arial, sans-serif`;
const mono = (s, w = 600) => `${w} ${s}px "JetBrains Mono", Consolas, monospace`;

function page(title, sub, foot) {
  const c = document.createElement("canvas");
  c.width = PAGE_W;
  c.height = PAGE_H;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, PAGE_W, PAGE_H);
  g.fillStyle = "#141a20";
  g.fillRect(0, 0, PAGE_W, 92);
  g.fillStyle = "#ffd23f";
  g.fillRect(0, 92, PAGE_W, 6);
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.font = font(40, 800);
  g.fillText(fit(g, title, 1150), M, 48);
  g.font = font(25, 600);
  g.textAlign = "right";
  g.fillText(fit(g, sub, 700), PAGE_W - M, 48);
  g.textAlign = "left";
  g.fillStyle = GREY;
  g.font = font(18, 500);
  g.fillText(foot, M, PAGE_H - 28);
  return { c, g };
}

/** Text auf Breite w kürzen */
function fit(g, s, w) {
  s = String(s ?? "");
  if (g.measureText(s).width <= w) return s;
  while (s.length > 1 && g.measureText(s + "…").width > w) s = s.slice(0, -1);
  return s + "…";
}
/** Umbruch; liefert die Zeilen */
function wrap(g, s, w) {
  const out = [];
  let l = "";
  for (const word of String(s).split(" ")) {
    const t = l ? `${l} ${word}` : word;
    if (g.measureText(t).width > w && l) {
      out.push(l);
      l = word;
    } else l = t;
  }
  if (l) out.push(l);
  return out;
}
function heading(g, t, x, y) {
  g.fillStyle = GREY;
  g.font = font(21, 800);
  g.fillText(t.toUpperCase(), x, y);
}

/**
 * Übersicht. o: { title, sub, foot, meta: [[Label, Wert]], cols: [[Titel, Gewicht]], rows: [[…]], rowColors,
 *                 sketch: { ip, legs: [{ lat, lon, color, label, dep }], map(ctx, rect, center, mpp), credit() }, notes: [{level, text}] }
 */
export async function overviewPage(o) {
  const { c, g } = page(o.title, o.sub, o.foot);
  let y = 150;
  // Kopfangaben
  const cw = (PAGE_W - 2 * M) / o.meta.length;
  o.meta.forEach(([k, v], i) => {
    const x = M + i * cw;
    heading(g, k, x, y);
    g.fillStyle = INK;
    g.font = mono(27, 700);
    g.fillText(fit(g, v, cw - 24), x, y + 36);
  });
  y += 90;
  // Tabelle
  const sum = o.cols.reduce((a, x) => a + x[1], 0);
  const W = PAGE_W - 2 * M;
  const maxRows = 560;
  const rh = Math.min(58, maxRows / Math.max(1, o.rows.length));
  const fs = Math.min(25, rh * 0.52);
  g.fillStyle = "#e9edf1";
  g.fillRect(M, y, W, 48);
  let x = M;
  const xs = o.cols.map(([t, w]) => {
    const x0 = x;
    const cwid = (w / sum) * W;
    x += cwid;
    g.fillStyle = GREY;
    g.font = font(19, 800);
    g.fillText(fit(g, t, cwid - 14), x0 + 10, y + 25);
    return [x0, cwid];
  });
  y += 48;
  o.rows.forEach((r, i) => {
    if (i % 2) {
      g.fillStyle = "#f6f8fa";
      g.fillRect(M, y, W, rh);
    }
    g.fillStyle = o.rowColors[i];
    g.fillRect(M, y + 3, 6, rh - 6);
    r.forEach((v, k) => {
      const [x0, cwid] = xs[k];
      const lvl = v && typeof v === "object" ? v.level : null;
      const t = v && typeof v === "object" ? v.text : v;
      if (lvl) {
        g.fillStyle = LZ_COLORS_LEVEL[lvl];
        g.beginPath();
        g.arc(x0 + 20, y + rh / 2, fs * 0.36, 0, 2 * Math.PI);
        g.fill();
      }
      g.fillStyle = INK;
      let f = fs;
      g.font = mono(f, k === 1 ? 800 : 600);
      const room = cwid - (lvl ? 44 : 14);
      while (g.measureText(t).width > room && f > 13) g.font = mono((f -= 1), k === 1 ? 800 : 600);
      g.fillText(fit(g, t, room), x0 + (lvl ? 36 : 10), y + rh / 2 + 1);
    });
    y += rh;
    g.strokeStyle = LINE;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(M, y);
    g.lineTo(PAGE_W - M, y);
    g.stroke();
  });
  y += 40;
  // unten links: Übersichtskarte (Nord oben), unten rechts: Hinweise
  const h = PAGE_H - 60 - y;
  const sw = 1080;
  heading(g, "Übersicht (Nord oben)", M, y);
  await drawSketch(g, o.sketch, M, y + 20, sw, h - 20);
  const nx = M + sw + 60,
    nw = PAGE_W - M - nx;
  heading(g, "Hinweise", nx, y);
  let ny = y + 44;
  g.font = font(24, 500);
  for (const n of o.notes) {
    const lines = wrap(g, n.text, nw - 36);
    if (ny + lines.length * 31 > PAGE_H - 60) break;
    g.fillStyle = LZ_COLORS_LEVEL[n.level] || "#9aa5b1";
    g.beginPath();
    g.arc(nx + 9, ny, 8, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = INK;
    lines.forEach((l) => {
      g.fillText(l, nx + 32, ny);
      ny += 31;
    });
    ny += 9;
  }
  return c;
}

/** Übersichtskarte (Nord oben) mit Luftbild; ohne Luftbild Skizze auf weißem Grund */
async function drawSketch(g, s, x, y, w, h) {
  const kx = 111320 * Math.cos((s.ip.lat * Math.PI) / 180),
    ky = 111320;
  const px = [0, ...s.legs.map((l) => (l.lon - s.ip.lon) * kx)],
    py = [0, ...s.legs.map((l) => (l.lat - s.ip.lat) * ky)];
  const x0 = Math.min(...px), x1 = Math.max(...px), y0 = Math.min(...py), y1 = Math.max(...py);
  // Rand für Beschriftungen und Abflugpfeile
  const mpp = Math.max((x1 - x0) / (w - 340), (y1 - y0) / (h - 170), 0.4);
  const mid = { lat: s.ip.lat + (y0 + y1) / 2 / ky, lon: s.ip.lon + (x0 + x1) / 2 / kx };
  const rect = { x, y, w, h };
  let map = null;
  if (s.map) {
    map = await s.map(g, rect, mid, mpp).catch((e) => {
      console.warn("Übersichtskarte", e);
      return null;
    });
    if (!map?.ok) {
      map = null;
      g.fillStyle = "#fff";
      g.fillRect(x, y, w, h);
    }
  }
  const P = map?.project || ((lat, lon) => ({ x: x + w / 2 + ((lon - mid.lon) * kx) / mpp, y: y + h / 2 - ((lat - mid.lat) * ky) / mpp }));
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.lineCap = "round";
  const ip = P(s.ip.lat, s.ip.lon);
  const legs = s.legs.map((l) => {
    const q = P(l.lat, l.lon),
      a = (l.dep * Math.PI) / 180;
    return { ...l, q, d: { x: q.x + 62 * Math.sin(a), y: q.y - 62 * Math.cos(a) } };
  });
  const stroke = (a, b, col, wd, dash = []) => {
    g.setLineDash(dash);
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.setLineDash([]);
  };
  // erst alle dunklen Ränder, dann alle Farben – sonst verdecken die Ränder nahe am IP die Nachbarrouten
  for (const edge of map ? [true, false] : [false])
    for (const l of legs) {
      stroke(ip, l.q, edge ? "rgba(0,0,0,0.6)" : l.color, edge ? 8 : 4);
      stroke(l.q, l.d, edge ? "rgba(0,0,0,0.6)" : l.color, edge ? 8 : 4, [10, 10]);
    }
  for (const l of legs) {
    g.fillStyle = l.color;
    g.strokeStyle = map ? "#000" : "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(l.q.x, l.q.y, 10, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
  }
  g.fillStyle = "#ffb347";
  g.strokeStyle = "#000";
  g.lineWidth = 2;
  g.fillRect(ip.x - 11, ip.y - 11, 22, 22);
  g.strokeRect(ip.x - 11, ip.y - 11, 22, 22);

  // Beschriftungen: Platz neben dem Punkt suchen, der Routen, Punkte und andere Kästen frei lässt
  const segPts = (a, b) => Array.from({ length: 41 }, (_, i) => [a.x + ((b.x - a.x) * i) / 40, a.y + ((b.y - a.y) * i) / 40]);
  const busy = legs.flatMap((l) => [...segPts(ip, l.q), ...segPts(l.q, l.d)]);
  const boxes = [
    { x: x + w - 230, y: y + h - 62, w: 230, h: 62 }, // Maßstab
    { x: x + 6, y: y + 6, w: 52, h: 66 }, // Nordpfeil
  ];
  const label = (t, p, r, fs, col = GREY) => {
    g.font = font(fs, 800);
    const bw = g.measureText(t).width + 16,
      bh = fs + 12;
    let best = null;
    for (let k = 0; k < 9; k++)
      for (const [cx, cy] of [[p.x + r, p.y - bh / 2], [p.x - r - bw, p.y - bh / 2], [p.x - bw / 2, p.y - r - bh], [p.x - bw / 2, p.y + r]])
        for (const sg of k ? [-1, 1] : [1]) {
          const b = { x: cx, y: cy + sg * k * (bh + 3), w: bw, h: bh };
          if (b.x < x + 4 || b.y < y + 4 || b.x + bw > x + w - 4 || b.y + bh > y + h - 4) continue;
          const hit = boxes.filter((o) => b.x < o.x + o.w + 3 && o.x < b.x + b.w + 3 && b.y < o.y + o.h && o.y < b.y + b.h).length;
          const on = busy.filter(([u, v]) => u > b.x - 4 && u < b.x + bw + 4 && v > b.y - 4 && v < b.y + bh + 4).length;
          const cost = hit * 1000 + on * 12 + k * 10;
          if (!best || cost < best.cost) best = { ...b, cost, k };
        }
    if (!best) return null;
    boxes.push(best);
    // weit versetzte Beschriftung mit dem Punkt verbinden
    const line = () => {
      if (best.k > 1) stroke(p, { x: Math.min(Math.max(p.x, best.x), best.x + bw), y: Math.min(Math.max(p.y, best.y), best.y + bh) }, col, 2);
    };
    const box = () => {
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.fillRect(best.x, best.y, bw, bh);
      g.strokeStyle = "rgba(0,0,0,0.45)";
      g.lineWidth = 1;
      g.strokeRect(best.x, best.y, bw, bh);
      g.font = font(fs, 800);
      g.fillStyle = INK;
      g.fillText(t, best.x + 8, best.y + bh / 2 + 1);
      // Farbe der Route am Rand der Beschriftung
      g.fillStyle = col;
      g.fillRect(best.x, best.y, 4, bh);
    };
    return { line, box };
  };
  const draw = [label("IP", ip, 18, 22, "#ffb347"), ...legs.map((l) => label(l.label, l.q, 18, 20, l.color))];
  for (const d of draw) d?.line();
  for (const d of draw) d?.box();

  // Nordpfeil und Maßstab
  g.fillStyle = "rgba(255,255,255,0.88)";
  g.fillRect(x + 8, y + 8, 44, 60);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(x + 30, y + 13);
  g.lineTo(x + 40, y + 36);
  g.lineTo(x + 30, y + 30);
  g.lineTo(x + 20, y + 36);
  g.fill();
  g.font = font(20, 800);
  g.textAlign = "center";
  g.fillText("N", x + 30, y + 53);
  const len = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter((m) => m / mpp <= 190).pop() || 50;
  const sw = len / mpp,
    sx = x + w - 20 - sw,
    sy = y + h - 16;
  g.fillStyle = "rgba(255,255,255,0.88)";
  g.fillRect(sx - 12, sy - 36, sw + 24, 46);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.lineCap = "butt";
  g.beginPath();
  g.moveTo(sx, sy - 8);
  g.lineTo(sx, sy);
  g.lineTo(sx + sw, sy);
  g.lineTo(sx + sw, sy - 8);
  g.stroke();
  g.fillStyle = INK;
  g.font = font(17, 700);
  g.fillText(len < 1000 ? `${len} m` : `${len / 1000} km`, sx + sw / 2, sy - 21);
  g.textAlign = "left";
  // Quelle
  if (map && s.credit) {
    g.font = font(14, 600);
    const cw = g.measureText(s.credit()).width;
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(x, y + h - 22, cw + 14, 22);
    g.fillStyle = "#fff";
    g.fillText(s.credit(), x + 7, y + h - 10);
  }
  g.restore();
  g.strokeStyle = LINE;
  g.lineWidth = 1.5;
  g.strokeRect(x, y, w, h);
  return !!map;
}

/** LZ-Blatt: Höhenprofil + Sektorrose + Bewertung. o: { title, sub, foot, flight, profOpt, lz, lzOpt, sight } */
export function lzPage(o) {
  const { c, g } = page(o.title, o.sub, o.foot);
  let y = 136;
  heading(g, "Höhenprofil mit Hindernissen", M, y);
  // Legende
  g.font = font(18, 600);
  let lx = M + 460;
  for (const [col, l] of [...PROFILE_LEGEND_LIGHT, ["#0b7a4b", "Flugweg"], [SIGHT_COLORS.on, "LZ sichtbar"], [SIGHT_COLORS.off, "LZ verdeckt"]]) {
    g.fillStyle = col;
    g.fillRect(lx, y - 8, 16, 16);
    g.fillStyle = INK;
    g.fillText(l, lx + 23, y + 1);
    lx += g.measureText(l).width + 52;
  }
  g.save();
  g.translate(M, y + 22);
  paintProfile(g, o.flight, { ...o.profOpt, light: true, fs: 19, k: 2 }, PAGE_W - 2 * M, 440);
  g.restore();
  y += 22 + 440 + 40;
  const size = PAGE_H - 60 - y;
  if (!o.lz) {
    g.fillStyle = INK;
    g.font = font(26);
    g.fillText("LZ-Analyse nicht verfügbar (Geländedaten nicht geladen).", M, y + 40);
    return c;
  }
  heading(g, "An- und Abflugsektoren", M, y);
  drawRose(g, M, y + 8, size - 8, o.lz, { ...o.lzOpt, light: true });
  // Bewertung
  const nx = M + size + 60,
    nw = PAGE_W - M - nx;
  heading(g, "LZ-Prüfung (Richtwerte)", nx, y);
  let ny = y + 46;
  for (const it of [...assessLz(o.lz, o.lzOpt), { level: o.sight.level, title: "LZ in Sicht", text: o.sight.text }]) {
    g.fillStyle = LZ_COLORS_LEVEL[it.level] || "#9aa5b1";
    g.beginPath();
    g.arc(nx + 11, ny, 10, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = INK;
    g.font = font(26, 700);
    g.fillText(fit(g, it.title, nw - 40), nx + 38, ny);
    ny += 32;
    g.fillStyle = "#3c4650";
    g.font = font(22, 500);
    for (const l of wrap(g, it.text, nw - 40)) {
      g.fillText(l, nx + 38, ny);
      ny += 28;
    }
    ny += 16;
  }
  g.fillStyle = GREY;
  g.font = font(18, 500);
  g.fillText("Ring: Hindernisverhältnis Höhe : Abstand – grün flacher 1:10, gelb bis 1:5, rot steiler", nx, PAGE_H - 74);
  return c;
}

export const toJpeg = (c, q = 0.86) =>
  new Promise((res, rej) =>
    c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res({ jpeg: new Uint8Array(a), w: c.width, h: c.height, blob: b })) : rej(new Error("Seite leer"))), "image/jpeg", q),
  );
