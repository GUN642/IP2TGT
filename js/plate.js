// Target Approach Plate: Kopfzeile, links Strecke IP -> TGT (Kurs oben), rechts LZ-Detail
// mit LZ-Kreis, An-/Abflug und Abstandsmaßen zu Hindernissen. Zeichnung auf Canvas.

import * as geo from "./geo.js?v=45";
import { isBlankImage } from "./imagery.js?v=45";
import { SYMBOLS } from "./symbols.js?v=45";

const DEG = Math.PI / 180;
const R_EARTH = 6371008.8;

export const PLATE_W = 2000;
export const PLATE_H = 1400;
const RED = "#e00000";

// ---------------------------------------------------------------------------
// Vektor-Aufzeichnung: jedes Element wird zusätzlich als Objekt festgehalten, damit die Plate
// als bearbeitbare PowerPoint-Datei (Formen, Textfelder, Tabelle) exportiert werden kann.
// ---------------------------------------------------------------------------

let V = null; // Liste der aufgezeichneten Elemente (Plate-Pixel)
let clipR = null; // aktueller Panel-Ausschnitt (Linien werden darauf beschnitten)
const rec = (o) => V && V.push(o);

/** Strecke a-b auf Rechteck r beschneiden (Liang-Barsky); null = außerhalb */
function clipSeg(a, b, r) {
  if (!r) return [a, b];
  let t0 = 0,
    t1 = 1;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const P = [-dx, dx, -dy, dy],
    Q = [a.x - r.x, r.x + r.w - a.x, a.y - r.y, r.y + r.h - a.y];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) {
      if (Q[i] < 0) return null;
    } else {
      const t = Q[i] / P[i];
      if (P[i] < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  if (t0 > t1) return null;
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ];
}
function recLine(a, b, color, width, o = {}) {
  const c = clipSeg(a, b, o.noClip ? null : clipR);
  if (!c) return;
  rec({ t: "line", a: c[0], b: c[1], color, width, dash: o.dash || null, head: !!o.head && Math.hypot(c[1].x - b.x, c[1].y - b.y) < 0.5, tail: !!o.tail && Math.hypot(c[0].x - a.x, c[0].y - a.y) < 0.5 });
}

/** Kreis zeichnen + aufzeichnen */
function circle(ctx, c, r, o = {}) {
  ctx.save();
  if (o.dash) ctx.setLineDash(o.dash);
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  if (o.fill) {
    ctx.fillStyle = o.fill;
    ctx.fill();
  }
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.width || 2;
    ctx.stroke();
  }
  ctx.restore();
  rec({ t: "ellipse", x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r, stroke: o.stroke || null, fill: o.fill || null, width: o.width || 2, dash: o.dash || null });
}

/** freier Text (ohne Kasten) zeichnen + aufzeichnen */
function text(ctx, s, x, y, o = {}) {
  ctx.save();
  ctx.font = FONT(o.size || 16, o.weight || 700);
  ctx.fillStyle = o.color || "#000";
  ctx.textAlign = o.align || "left";
  ctx.textBaseline = o.baseline || "middle";
  if (o.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 3;
  }
  ctx.fillText(s, x, y);
  const w = ctx.measureText(s).width;
  ctx.restore();
  const fs = o.size || 16;
  const bx = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
  const by = o.baseline === "bottom" ? y - fs * 1.2 : y - fs * 0.6;
  rec({ t: "text", x: bx - 2, y: by, w: w + 4, h: fs * 1.2, s, size: fs, color: o.color || "#000", align: o.align || "left", bold: (o.weight || 700) >= 600 });
}

/** Panel-Hintergrund (Karte ohne Beschriftung) als Bild festhalten */
function recPanelImage(ctx, r) {
  if (!V) return;
  try {
    const c = document.createElement("canvas");
    c.width = Math.round(r.w);
    c.height = Math.round(r.h);
    c.getContext("2d").drawImage(ctx.canvas, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    rec({ t: "img", data: c.toDataURL("image/jpeg", 0.88), x: r.x, y: r.y, w: r.w, h: r.h });
  } catch {
    // Luftbild-Server ohne CORS: Hintergrund nicht exportierbar
    rec({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.h, fill: "#6b705c" });
  }
}

// Hubschraubersymbole (Draufsicht, maßstabsgetreu)
const symCache = new Map();
function loadSymbol(type, chalk) {
  const set = SYMBOLS[type] || SYMBOLS.CH53;
  const def = set[String(chalk)] || set["0"];
  if (!symCache.has(def.src))
    symCache.set(
      def.src,
      new Promise((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = def.src;
      }),
    );
  return symCache.get(def.src).then((im) => (im ? { im, def, chalk } : null));
}

/**
 * Symbol mit Rotormitte auf p zeichnen; rotDeg = Drehung auf der Plate (0 = Nase oben),
 * mpp = Meter pro Plate-Pixel. Bei Chalk > 4 Nummer daneben.
 */
function drawSymbol(ctx, sym, p, rotDeg, mpp) {
  const { im, def, chalk } = sym;
  const k = def.mpp / mpp; // Plate-Pixel je Bildpixel
  const w = def.w * k,
    h = def.h * k;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rotDeg * DEG);
  ctx.drawImage(im, -def.cx * k, -def.cy * k, w, h);
  ctx.restore();
  // Bildmitte für den Export (PowerPoint dreht um die Bildmitte)
  const ox = (def.w / 2 - def.cx) * k,
    oy = (def.h / 2 - def.cy) * k;
  const ca = Math.cos(rotDeg * DEG),
    sa = Math.sin(rotDeg * DEG);
  const mx = p.x + ox * ca - oy * sa,
    my = p.y + ox * sa + oy * ca;
  rec({ t: "img", src: def.src, x: mx - w / 2, y: my - h / 2, w, h, rot: rotDeg, name: `Symbol Chalk ${chalk}` });
  if (chalk > 4)
    labelBox(ctx, String(chalk), p.x + Math.max(w, h) * 0.42, p.y - Math.max(w, h) * 0.42, { anchor: "center", size: 18 });
}

/** Leitungen (rot) und Einzelhindernisse (rotes Hindernissymbol) im Ausschnitt rect */
function drawObstacles(ctx, proj, r, P, detail) {
  const ob = P.obstacles || {};
  const inR = (q, m = 0) => q.x > r.x - m && q.x < r.x + r.w + m && q.y > r.y - m && q.y < r.y + r.h + m;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  for (const sp of ob.spans || []) {
    const a = proj(sp.a.lat, sp.a.lon),
      b = proj(sp.b.lat, sp.b.lon);
    if (!clipSeg(a, b, r)) continue;
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = detail ? 6 : 5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.lineWidth = detail ? 3.5 : 3;
    ctx.stroke();
    recLine(a, b, RED, detail ? 3.5 : 3);
  }
  ctx.restore();
  // Masten der Leitungen: kleine rote Punkte
  for (const t of ob.towers || []) {
    const q = proj(t.lat, t.lon);
    if (inR(q)) circle(ctx, q, detail ? 6 : 4.5, { fill: RED, stroke: "#000", width: 1.2 });
  }
  // Einzelhindernisse (Mast, Windrad, Schornstein …): Luftfahrt-Hindernissymbol + Höhe
  for (const t of ob.points || []) {
    const q = proj(t.lat, t.lon);
    if (!inR(q)) continue;
    const sz = detail ? 15 : 12;
    const pts = [
      { x: q.x - sz * 0.7, y: q.y + sz * 0.55 },
      { x: q.x, y: q.y - sz },
      { x: q.x + sz * 0.7, y: q.y + sz * 0.55 },
    ];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [col, wd] of [
      ["#000", 6],
      [RED, 3.5],
    ]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = wd;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.stroke();
    }
    ctx.restore();
    recLine(pts[0], pts[1], RED, 3.5);
    recLine(pts[1], pts[2], RED, 3.5);
    circle(ctx, { x: q.x, y: q.y + sz * 0.2 }, 3, { fill: RED });
    labelBox(ctx, `${t.est ? "~" : ""}${Math.round(t.h / geo.FT)} ft`, q.x + sz + 4, q.y, { bg: RED, fg: "#fff", size: detail ? 16 : 14 });
  }
}

// ---------------------------------------------------------------------------
// Kacheln
// ---------------------------------------------------------------------------

const imgCache = new Map();
function loadImg(url) {
  if (!imgCache.has(url)) {
    imgCache.set(
      url,
      new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = "anonymous";
        const t = setTimeout(() => resolve(null), 20000);
        im.onload = () => {
          clearTimeout(t);
          resolve(im);
        };
        im.onerror = () => {
          clearTimeout(t);
          imgCache.delete(url);
          resolve(null);
        };
        im.src = url;
      }),
    );
  }
  return imgCache.get(url);
}

/** Kachel per fetch laden (so wie der 3D-Globus) – manche Proxys/Filter behandeln <img> anders */
const fetchCache = new Map();
function fetchImg(url) {
  if (!fetchCache.has(url)) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    fetchCache.set(
      url,
      fetch(url, { mode: "cors", signal: ctl.signal })
        .then((r) => (r.ok ? r.blob() : null))
        .then((b) => (b && b.size ? createImageBitmap(b) : null))
        .catch(() => null)
        .then((im) => {
          clearTimeout(t);
          if (!im) fetchCache.delete(url);
          return im;
        }),
    );
  }
  return fetchCache.get(url);
}

const mercX = (lon, z) => ((lon + 180) / 360) * 256 * 2 ** z;
const mercY = (lat, z) => {
  const r = lat * DEG;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 256 * 2 ** z;
};

/**
 * Zeichnet Luftbild in rect, Mittelpunkt center, Kurs `courseDeg` zeigt nach oben,
 * Maßstab mpp (Meter pro Plate-Pixel). Liefert project(lat, lon) -> {x, y}.
 */
async function drawMap(ctx, rect, center, courseDeg, mpp, tiles) {
  const cos = Math.cos(center.lat * DEG);
  let z = Math.min(tiles.maxZoom, Math.max(1, Math.ceil(Math.log2((156543.03392 * cos) / mpp))));
  let tileMpp = (156543.03392 * cos) / 2 ** z;
  let s = tileMpp / mpp; // Plate-Pixel je Kachelpixel
  let off = Math.ceil(Math.hypot(rect.w, rect.h) / s) + 4;
  while (off > 4096 && z > 1) {
    z--;
    tileMpp *= 2;
    s = tileMpp / mpp;
    off = Math.ceil(Math.hypot(rect.w, rect.h) / s) + 4;
  }
  const cx = mercX(center.lon, z),
    cy = mercY(center.lat, z);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = off;
  const oc = canvas.getContext("2d");
  oc.fillStyle = "#6b705c";
  oc.fillRect(0, 0, off, off);
  const x0 = Math.floor((cx - off / 2) / 256),
    x1 = Math.floor((cx + off / 2) / 256);
  const y0 = Math.floor((cy - off / 2) / 256),
    y1 = Math.floor((cy + off / 2) / 256);
  const jobs = [];
  const src = tiles.basemap; // aerial (Google) | globe | topo | osm
  if (src !== "globe")
    for (let tx = x0; tx <= x1; tx++)
      for (let ty = y0; ty <= y1; ty++) {
        const n = 2 ** z;
        const xx = ((tx % n) + n) % n;
        let load;
        if (src === "topo")
          load = loadImg(`https://${"abc"[(xx + ty) % 3]}.tile.opentopomap.org/${z}/${xx}/${ty}.png`);
        else if (src === "osm") load = loadImg(`https://tile.openstreetmap.org/${z}/${xx}/${ty}.png`);
        else {
          // Luftbild ausschließlich von Google
          load = tiles.source ? tiles.source(xx, ty, z, tiles.diag, src) : Promise.resolve(null);
        }
        jobs.push(
          load.then((im) => {
            if (im) {
              oc.drawImage(im, tx * 256 - (cx - off / 2), ty * 256 - (cy - off / 2), 256, 256);
              tiles.ok++;
            } else tiles.fail++;
          }),
        );
      }
  const okBefore = tiles.ok,
    failBefore = tiles.fail;
  await Promise.all(jobs);
  if (!tiles.alive()) throw new Error("abgebrochen");
  const okHere = tiles.ok - okBefore,
    failHere = tiles.fail - failBefore;

  const a = -courseDeg * DEG;
  const mx = rect.x + rect.w / 2,
    my = rect.y + rect.h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  // Ersatz: Kacheln nicht ladbar -> Aufnahme senkrecht von oben aus dem 3D-Globus (bereits kursoben)
  let captured = null;
  const wantCapture = src === "globe" || (src === "aerial" && okHere < (okHere + failHere) * 0.6);
  if (wantCapture && !tiles.capture) tiles.diag.errors.push("Globus-Aufnahme: 3D-Globus nicht aktiv");
  if (wantCapture && tiles.capture) {
    captured = await tiles.capture(center, courseDeg, rect.w * mpp, rect.h * mpp).catch((e) => {
      tiles.diag.errors.push(`Globus-Aufnahme: ${e?.message || e}`);
      return null;
    });
    if (captured && isBlankImage(captured.canvas)) {
      if (!tiles.diag.errors.includes("Globus-Aufnahme leer")) tiles.diag.errors.push("Globus-Aufnahme leer");
      tiles.diag.captureBlank = (tiles.diag.captureBlank || 0) + 1;
    }
  }
  if (!tiles.alive()) {
    ctx.restore();
    throw new Error("abgebrochen");
  }
  if (captured) {
    const k = captured.mpp / mpp;
    const cw = captured.canvas.width * k,
      ch = captured.canvas.height * k;
    ctx.drawImage(captured.canvas, mx - cw / 2, my - ch / 2, cw, ch);
    tiles.diag.capture = (tiles.diag.capture || 0) + 1;
  } else {
    ctx.translate(mx, my);
    ctx.rotate(a);
    ctx.scale(s, s);
    ctx.drawImage(canvas, -off / 2, -off / 2);
  }
  ctx.restore();

  const ca = Math.cos(a),
    sa = Math.sin(a);
  return (lat, lon) => {
    const dx = (mercX(lon, z) - cx) * s,
      dy = (mercY(lat, z) - cy) * s;
    return { x: mx + dx * ca - dy * sa, y: my + dx * sa + dy * ca };
  };
}

/**
 * Luftbild (Nord oben) für die Übersichtskarte im Briefing-Paket. P wie bei renderPlate (tileSource,
 * capture, basemap). Liefert { project, ok } – ok = false, wenn kein Bild geladen werden konnte.
 */
export async function drawAerial(ctx, rect, center, mpp, P) {
  const tiles = {
    alive: () => true,
    basemap: P.basemap === "globe" ? "globe" : "aerial",
    source: P.tileSource || null,
    capture: P.capture || null,
    maxZoom: 19,
    ok: 0,
    fail: 0,
    diag: { google: { ok: 0, fail: 0 }, errors: [] },
  };
  const project = await drawMap(ctx, rect, center, 0, mpp, tiles);
  const captured = (tiles.diag.capture || 0) - (tiles.diag.captureBlank || 0);
  return { project, ok: tiles.ok > 0 || captured > 0 };
}

// ---------------------------------------------------------------------------
// Zeichenhelfer
// ---------------------------------------------------------------------------

// bereits platzierte Beschriftungen (Überlappungen vermeiden)
let placed = [];
// Freihaltezonen (Routen, LZs): Beschriftungen und Kästen weichen ihnen aus
let keep = [];
const keepSeg = (a, b, pad = 7) => keep.push({ a, b, pad });
const keepCirc = (c, r) => keep.push({ c, r });
function hitsKeep(r) {
  for (const k of keep) {
    if (k.c) {
      const nx = Math.max(r.x, Math.min(k.c.x, r.x + r.w)),
        ny = Math.max(r.y, Math.min(k.c.y, r.y + r.h));
      if (Math.hypot(nx - k.c.x, ny - k.c.y) < k.r) return true;
    } else if (clipSeg(k.a, k.b, { x: r.x - k.pad, y: r.y - k.pad, w: r.w + 2 * k.pad, h: r.h + 2 * k.pad })) return true;
  }
  return false;
}
const insideClip = (r) => !clipR || (r.x >= clipR.x + 3 && r.y >= clipR.y + 3 && r.x + r.w <= clipR.x + clipR.w - 3 && r.y + r.h <= clipR.y + clipR.h - 3);
/** freie Position für einen Kasten w × h nahe (bx, by): ohne Überlappung mit Beschriftungen und Freihaltezonen */
function freeSpot(bx, by, w, h, cands = []) {
  const ok = (x, y) => {
    const r = { x, y, w, h };
    return !overlaps(r) && !hitsKeep(r) && insideClip(r);
  };
  for (const c of cands) if (ok(c.x, c.y)) return c;
  if (!keep.length) return null;
  const tries = [];
  for (const fy of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, 3.3, -3.3, 4.2, -4.2])
    for (const fx of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) tries.push([fx * (w + 20), fy * h]);
  tries.sort((p, q) => Math.hypot(p[0], p[1] * 1.6) - Math.hypot(q[0], q[1] * 1.6));
  for (const [dx, dy] of tries) if (ok(bx + dx, by + dy)) return { x: bx + dx, y: by + dy };
  return null;
}
const overlaps = (r) =>
  placed.some((p) => r.x < p.x + p.w + 4 && r.x + r.w + 4 > p.x && r.y < p.y + p.h + 4 && r.y + r.h + 4 > p.y);

const FONT = (px, w = 700) => `${w} ${px}px Arial, "Helvetica Neue", sans-serif`;

function labelBox(ctx, text, x, y, opt = {}) {
  const lines = String(text).split("\n");
  const fs = opt.size || 22;
  ctx.font = FONT(fs);
  const padX = 7,
    padY = 4,
    lh = fs * 1.15;
  const wt = (i) => (i === 0 && lines.length > 1 ? 800 : 700);
  const w =
    Math.max(
      ...lines.map((l, i) => {
        ctx.font = FONT(fs, wt(i));
        return ctx.measureText(l).width;
      }),
    ) +
    padX * 2 +
    4;
  ctx.font = FONT(fs);
  const h = lines.length * lh + padY * 2;
  let bx = x,
    by = y;
  if (opt.anchor === "center") {
    bx -= w / 2;
    by -= h / 2;
  } else if (opt.anchor === "right") {
    bx -= w;
    by -= h / 2;
  } else by -= h / 2;
  // Alternativpositionen (z. B. andere Ecke) als linke obere Ecke des Kastens
  const cands = (opt.cands || []).map((c) => ({ x: c.anchor === "right" ? c.x - w : c.x, y: c.y - (c.top ? 0 : h / 2) }));
  const f = freeSpot(bx, by, w, h, cands);
  if (f) {
    bx = f.x;
    by = f.y;
  } else for (let i = 0; i < 12 && overlaps({ x: bx, y: by, w, h }); i++) by += h * 0.55;
  placed.push({ x: bx, y: by, w, h });
  rec({ t: "box", x: bx, y: by, w, h, lines, size: fs, bg: opt.bg || "#ffff00", fg: opt.fg || "#000", border: opt.border || "#000" });
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = opt.bg || "#ffff00";
  ctx.fillRect(bx, by, w, h);
  ctx.restore();
  ctx.strokeStyle = opt.border || "#000";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(bx, by, w, h);
  ctx.fillStyle = opt.fg || "#000";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => {
    ctx.font = FONT(fs, wt(i));
    ctx.fillText(l, bx + padX, by + padY + lh * (i + 0.5));
  });
  return { x: bx, y: by, w, h };
}

function arrowHead(ctx, x, y, ang, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.45);
  ctx.lineTo(-size, size * 0.45);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function line(ctx, a, b, color, width, head = false, tail = false) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  if (head) arrowHead(ctx, b.x, b.y, ang, width * 5, color);
  if (tail) arrowHead(ctx, a.x, a.y, ang + Math.PI, width * 5, color);
  recLine(a, b, color, width, { head, tail });
}

/** Overshoot heading eines anderen Luftfahrzeugs: dezent (weiß, gestrichelt, schmal) */
function otherDeparture(ctx, proj, rect, o, lenM, r0) {
  if (!isFinite(o.depTrue)) return;
  const q = proj(o.lat, o.lon);
  const e = geo.direct(o.lat, o.lon, o.depTrue, lenM);
  const p = proj(e.lat, e.lon);
  const ang = Math.atan2(p.y - q.y, p.x - q.x);
  const a = { x: q.x + Math.cos(ang) * r0, y: q.y + Math.sin(ang) * r0 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  arrowHead(ctx, p.x, p.y, ang, 11, "rgba(255,255,255,0.9)");
  ctx.restore();
  recLine(a, p, "#ffffff", 2, { dash: [10, 7], head: true });
  const inside = p.x > rect.x + 30 && p.x < rect.x + rect.w - 30 && p.y > rect.y + 20 && p.y < rect.y + rect.h - 20;
  if (inside && isFinite(o.depMag))
    labelBox(ctx, `${geo.fmtCourse(o.depMag)}°`, p.x + Math.cos(ang) * 22, p.y + Math.sin(ang) * 16, {
      anchor: "center",
      size: 15,
      bg: "rgba(0,0,0,0.7)",
      fg: "#fff",
    });
}

/** Großer roter, gebogener Go-around-Pfeil (Formation dreht links bzw. rechts herum) am Rand von rect */
function goAroundArrow(ctx, rect, dir) {
  const right = dir === "right";
  const r = Math.min(110, rect.w * 0.12);
  const cy = rect.y + rect.h * 0.34;
  const cx = right ? rect.x + rect.w - 70 - r : rect.x + 70 + r;
  // Start unten (geradeaus Steigflug), dann 200° Kurve in Drehrichtung
  const a0 = right ? Math.PI : 0;
  const sweep = (200 * Math.PI) / 180;
  const pts = [{ x: cx + Math.cos(a0) * r, y: cy + r * 1.1 }];
  const N = 36;
  for (let i = 0; i <= N; i++) {
    const a = right ? a0 + (sweep * i) / N : a0 - (sweep * i) / N;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  const wdt = 11;
  const draw = (color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  };
  const n = pts.length;
  // Linie etwas vor der Spitze enden lassen, damit die Pfeilspitze sauber sitzt
  const tip = pts[n - 1],
    prev = pts[n - 3];
  const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
  const tipOut = { x: tip.x + Math.cos(ang) * wdt * 2.2, y: tip.y + Math.sin(ang) * wdt * 2.2 };
  ctx.save();
  draw("#ffffff", wdt + 5);
  arrowHead(ctx, tipOut.x + Math.cos(ang) * 3, tipOut.y + Math.sin(ang) * 3, ang, wdt * 4.6, "#ffffff");
  draw(RED, wdt);
  arrowHead(ctx, tipOut.x, tipOut.y, ang, wdt * 4, RED);
  ctx.restore();
  rec({ t: "path", pts: [...pts, tipOut], color: RED, width: wdt, head: true, name: "Go around" });
  labelBox(ctx, `GO AROUND\n${right ? "RIGHT" : "LEFT"}`, cx, cy + r * 1.1 + 34, { anchor: "center", size: 18, bg: RED, fg: "#fff" });
}

function northIndicator(ctx, x, y, r, courseDeg) {
  if (V) {
    // für den Export als eigenes kleines Bild
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(r * 2.5);
    const g = c.getContext("2d");
    drawNorth(g, c.width / 2, c.height / 2, r, courseDeg);
    rec({ t: "img", data: c.toDataURL("image/png"), x: x - c.width / 2, y: y - c.height / 2, w: c.width, h: c.height, name: "Nordpfeil" });
  }
  drawNorth(ctx, x, y, r, courseDeg);
}
function drawNorth(ctx, x, y, r, courseDeg) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(160,160,160,0.9)";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(-courseDeg * DEG);
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.12);
  ctx.lineTo(-r * 0.22, -r * 0.8);
  ctx.lineTo(r * 0.22, -r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = FONT(r * 0.85, 900);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", 0, r * 0.04);
  ctx.restore();
}

// lokale Meter um einen Bezugspunkt
function localFrame(ref) {
  const kx = Math.cos(ref.lat * DEG) * R_EARTH * DEG,
    ky = R_EARTH * DEG;
  return {
    to: (p) => [(p.lon - ref.lon) * kx, (p.lat - ref.lat) * ky],
    from: (x, y) => ({ lat: ref.lat + y / ky, lon: ref.lon + x / kx }),
  };
}

function nearestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return [ax + t * dx, ay + t * dy];
}

/** Hindernisse nahe der LZ: nächster Punkt je Objekt, Abstand ab LZ-Rand */
function lzClearances(P, R) {
  const f = localFrame(P.tgt);
  const cands = [];
  const add = (x, y, label) => {
    const d = Math.hypot(x, y);
    const clr = d - R;
    if (clr > 2 && clr < 150) cands.push({ x, y, d, clr, ang: Math.atan2(y, x), label });
  };
  for (const b of P.obstacles.buildings || []) {
    const ring = b.ring.map(([la, lo]) => f.to({ lat: la, lon: lo }));
    let best = null;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        c = ring[(i + 1) % ring.length];
      const q = nearestOnSegment(0, 0, a[0], a[1], c[0], c[1]);
      const d = Math.hypot(q[0], q[1]);
      if (!best || d < best.d) best = { d, q };
    }
    if (best) add(best.q[0], best.q[1], `Gebäude ${Math.round(b.height)} m`);
  }
  for (const t of P.obstacles.lzTrees || []) {
    const [x, y] = f.to(t);
    const d = Math.hypot(x, y) || 1;
    const r = t.h * (t.conifer ? 0.18 : 0.3);
    add((x * (d - r)) / d, (y * (d - r)) / d, `Baum ~${Math.round(t.h)} m`);
  }
  for (const t of [...(P.obstacles.towers || []), ...(P.obstacles.points || [])]) {
    const [x, y] = f.to(t);
    add(x, y, `${t.label || "Mast"} ${t.est ? "~" : ""}${Math.round(t.h)} m`);
  }
  for (const sp of P.obstacles.spans || []) {
    const a = f.to(sp.a),
      b = f.to(sp.b);
    const q = nearestOnSegment(0, 0, a[0], a[1], b[0], b[1]);
    add(q[0], q[1], "Leitung");
  }
  cands.sort((a, b) => a.clr - b.clr);
  const chosen = [];
  for (const c of cands) {
    if (chosen.length >= 4) break;
    if (chosen.every((o) => Math.abs(((c.ang - o.ang + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 50 * DEG))
      chosen.push(c);
  }
  return chosen.map((c) => ({ ...c, edge: f.from((c.x / c.d) * R, (c.y / c.d) * R), obj: f.from(c.x, c.y) }));
}

// ---------------------------------------------------------------------------
// Plate
// ---------------------------------------------------------------------------

/**
 * P: { header:{callsign, sequence, alternate, lz, grid, elev, remarks}, tgt, ip, courseTrue, courseMag,
 *      depTrue, depMag, eteSec, unit:{f,lbl}, lzDiameter, obstacles:{buildings, lzTrees, towers, points, spans} }
 */
let renderSeq = 0;
export async function renderPlate(canvas, P, onStatus = () => {}) {
  const mySeq = ++renderSeq;
  try {
    return await renderPlateInner(canvas, P, onStatus, () => mySeq === renderSeq);
  } catch (e) {
    if (mySeq !== renderSeq) return { cancelled: true, tilesOk: 1, diag: null };
    throw e;
  }
}

async function renderPlateInner(canvas, P, onStatus, alive) {
  placed = [];
  keep = [];
  V = [];
  clipR = null;
  const basemap = ["topo", "osm", "globe"].includes(P.basemap) ? P.basemap : "aerial";
  const aerial = basemap !== "topo" && basemap !== "osm";
  const tiles = {
    alive,
    basemap,
    source: aerial ? P.tileSource || null : null,
    capture: aerial ? P.capture || null : null,
    maxZoom: basemap === "topo" ? 17 : Math.min(19, P.maxZoom || 19),
    ok: 0,
    fail: 0,
    diag: { globe: { ok: 0, fail: 0 }, bing: { ok: 0, fail: 0 },
      google: { ok: 0, fail: 0 }, esri: { fetch: { ok: 0, fail: 0 }, img: { ok: 0, fail: 0 } }, errors: [] },
  };
  // Darstellungsoptionen je Seite (L = Strecke, R = LZ-Detail); fehlend = anzeigen
  const S = (side, k) => P.show?.[side]?.[k] !== false;
  canvas.width = PLATE_W;
  canvas.height = PLATE_H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PLATE_W, PLATE_H);

  // ---------------- Kopfzeile ----------------
  const cols = [
    ["CALLSIGN", 190, P.header.callsign],
    ["SEQUENCE", 260, P.header.sequence],
    ["ALTERNATE LZ", 208, P.header.alternate],
    ["LZ", 114, P.header.lz],
    ["GRID", 191, P.header.grid],
    ["ELEV", 78, P.header.elev],
    ["REMARKS", 275, P.header.remarks],
  ];
  const k = PLATE_W / cols.reduce((a, c) => a + c[1], 0);
  const hh = 24,
    vh = 44;
  rec({ t: "table", y: 0, hh, vh, cols: cols.map(([title, w0, val]) => ({ title, w: w0 * k, val: String(val ?? "") })) });
  let x = 0;
  for (const [title, w0, val] of cols) {
    const w = w0 * k;
    ctx.fillStyle = "#7f7f7f";
    ctx.fillRect(x, 0, w, hh);
    ctx.fillStyle = "#efefe8";
    ctx.fillRect(x, hh, w, vh);
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, 0, w, hh);
    ctx.strokeRect(x, hh, w, vh);
    ctx.fillStyle = "#fff";
    ctx.font = FONT(15, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, x + w / 2, hh / 2 + 1);
    ctx.fillStyle = "#000";
    let fs = 22;
    ctx.font = FONT(fs, 700);
    const text = String(val ?? "");
    while (ctx.measureText(text).width > w - 12 && fs > 11) ctx.font = FONT(--fs, 700);
    ctx.fillText(text, x + w / 2, hh + vh / 2 + 1);
    x += w;
  }
  const top = hh + vh;
  const half = PLATE_W / 2;
  const left = { x: 0, y: top, w: half - 1, h: PLATE_H - top };
  const right = { x: half + 1, y: top, w: half - 1, h: PLATE_H - top };

  const crsTxt = `${geo.fmtCourse(P.courseMag)}°`;
  const depTxt = `${geo.fmtCourse(P.depMag)}°`;
  const eteTxt = geo.fmtTime(P.eteSec);
  const ipToTgt = geo.inverse(P.ip.lat, P.ip.lon, P.tgt.lat, P.tgt.lon);
  const L = ipToTgt.distance;

  // ---------------- Links: Strecke IP -> TGT ----------------
  onStatus("Luftbild Strecke IP → TGT …");
  const mppL = L / (left.h * 0.8);
  const mid = geo.direct(P.ip.lat, P.ip.lon, ipToTgt.course1, L * 0.52);
  const projL = await drawMap(ctx, left, mid, P.courseTrue, mppL, tiles);
  recPanelImage(ctx, left);
  clipR = left;
  const ipP = projL(P.ip.lat, P.ip.lon);
  const tgtP = projL(P.tgt.lat, P.tgt.lon);
  const Y = "#ffff00";
  const ipIn = { x: ipP.x - (tgtP.x - ipP.x) * 0.08, y: ipP.y - (tgtP.y - ipP.y) * 0.08 };
  const depEnd = geo.direct(P.tgt.lat, P.tgt.lon, P.depTrue, L * 0.07);
  const dP = projL(depEnd.lat, depEnd.lon);
  const rT = Math.max(16, (P.lzDiameter / 2 / mppL) * 1.0);
  // Freihaltezonen links: eigene Route, LZ, IP, Abflug sowie Routen/LZs/Overshoots der anderen
  keepSeg(ipIn, ipP);
  keepSeg(ipP, tgtP, 9);
  keepSeg(tgtP, dP);
  keepCirc(tgtP, rT + 6);
  keepCirc(ipP, 34);
  for (const o of P.others || []) {
    const q = projL(o.lat, o.lon);
    if (S("L", "others")) {
      keepSeg(ipP, q, 5);
      keepCirc(q, 16);
    }
    if (S("L", "os") && isFinite(o.depTrue)) {
      const e = geo.direct(o.lat, o.lon, o.depTrue, L * 0.06);
      keepSeg(q, projL(e.lat, e.lon), 5);
    }
  }
  if (S("L", "obst")) drawObstacles(ctx, projL, left, P, false);
  // Anflug unterhalb des IP
  line(ctx, ipIn, { x: ipP.x, y: ipP.y + 18 }, Y, 3, true);
  line(ctx, ipP, tgtP, Y, 3.5);
  // Abflug
  const dir = Math.atan2(dP.y - tgtP.y, dP.x - tgtP.x);
  line(ctx, { x: tgtP.x + Math.cos(dir) * rT, y: tgtP.y + Math.sin(dir) * rT }, dP, Y, 3, true);
  labelBox(ctx, depTxt, dP.x + 16, dP.y + 6);
  // Distanzmarken ab TGT
  const step = P.unit.f / 10;
  const len = (i) => (i % 5 === 0 ? 16 : 9);
  const nx = -(tgtP.y - ipP.y),
    ny = tgtP.x - ipP.x;
  const nl = Math.hypot(nx, ny);
  for (let i = 1; S("L", "dist") && i * step < L - step * 0.5; i++) {
    const p = geo.direct(P.tgt.lat, P.tgt.lon, ipToTgt.course2 + 180, i * step);
    const q = projL(p.lat, p.lon);
    const red = i % 5 === 0;
    line(ctx, { x: q.x - (nx / nl) * len(i), y: q.y - (ny / nl) * len(i) }, q, red ? RED : Y, red ? 3 : 2.5);
    if (red)
      text(
        ctx,
        String((i / 10).toFixed(1))
          .replace(".", ",")
          .replace(",0", ""),
        q.x - (nx / nl) * 26,
        q.y - (ny / nl) * 26,
        { size: 22, color: Y, align: "right", shadow: true },
      );
  }
  // Weitere LZs vom selben IP (Deconfliction): gestrichelter Anflug + Markierung
  const inRect = (q, r) => q.x > r.x + 8 && q.x < r.x + r.w - 8 && q.y > r.y + 8 && q.y < r.y + r.h - 8;
  for (const o of P.others || []) {
    const q = projL(o.lat, o.lon);
    if (!inRect(q, left)) continue;
    if (S("L", "others")) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left.x, left.y, left.w, left.h);
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(ipP.x, ipP.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    recLine(ipP, q, "#ffffff", 2, { dash: [12, 9] });
    circle(ctx, q, 11, { stroke: "#ffffff", width: 3 });
    }
    if (S("L", "os")) otherDeparture(ctx, projL, left, o, L * 0.06, S("L", "others") ? 13 : 0);
    if (S("L", "labels"))
      labelBox(ctx, `${o.name}${o.cs ? " · " + o.cs : ""}`, q.x + 18, q.y, { size: 16, bg: "rgba(0,0,0,0.75)", fg: "#fff" });
  }
  // TGT-Kreis + IP-Quadrat
  circle(ctx, tgtP, rT, { stroke: Y, width: 3.5 });
  labelBox(ctx, "TGT", tgtP.x - rT - 14, tgtP.y, { anchor: "right" });
  ctx.strokeStyle = Y;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(ipP.x - 22, ipP.y - 22, 44, 44);
  rec({ t: "rect", x: ipP.x - 22, y: ipP.y - 22, w: 44, h: 44, stroke: Y, width: 3.5 });
  labelBox(ctx, "IP", ipP.x - 40, ipP.y, { anchor: "right" });
  const qb = { x: ipP.x + (tgtP.x - ipP.x) * 0.22, y: ipP.y + (tgtP.y - ipP.y) * 0.22 };
  labelBox(ctx, `${crsTxt}\n${eteTxt}`, qb.x - 80, qb.y, { anchor: "right", size: 24 });
  // Hindernisse auf der Strecke (Leitungskreuzungen)
  for (const w of S("L", "obst") ? P.obstacles.wires || [] : []) {
    const q = projL(w.lat, w.lon);
    if (q.y < left.y || q.y > left.y + left.h) continue;
    labelBox(ctx, `⚡ ${w.est ? "~" : ""}${Math.round(w.agl / geo.FT)} ft`, q.x + 22, q.y, {
      bg: "#e00000",
      fg: "#fff",
      size: 18,
    });
  }
  {
    // Nordpfeil: erste freie Position (unten rechts, unten links, oben rechts, oben links)
    const nr = 44 * 1.25;
    const spots = [
      [left.x + left.w * 0.74, left.y + left.h - 70],
      [left.x + left.w * 0.26, left.y + left.h - 70],
      [left.x + left.w - 80, left.y + left.h * 0.5],
      [left.x + 80, left.y + left.h * 0.5],
    ];
    const sp = spots.find(([x, y]) => {
      const r = { x: x - nr, y: y - nr, w: 2 * nr, h: 2 * nr };
      return !hitsKeep(r) && !overlaps(r);
    }) || spots[0];
    placed.push({ x: sp[0] - nr, y: sp[1] - nr, w: 2 * nr, h: 2 * nr });
    northIndicator(ctx, sp[0], sp[1], 44, P.courseTrue);
  }
  // Anflugzeit, Sonne & Mond (Briefing)
  if (S("L", "astro") && P.astro && P.astro.length) {
    const fs = 17;
    ctx.font = FONT(fs);
    const lines = P.astro.length;
    const hBox = lines * fs * 1.15 + 8;
    const warnIdx = P.astro.findIndex((l) => l.startsWith("!"));
    const txt = P.astro.map((l) => l.replace(/^!/, "")).join("\n");
    const box = labelBox(ctx, txt, left.x + 12, left.y + 12 + hBox / 2, {
      size: fs,
      bg: "#ffffff",
      cands: [
        { x: left.x + 12, y: left.y + 12, top: true },
        { x: left.x + left.w - 12, y: left.y + 12, top: true, anchor: "right" },
        { x: left.x + 12, y: left.y + left.h - 12 - hBox },
        { x: left.x + left.w - 12, y: left.y + left.h - 12 - hBox, anchor: "right" },
      ].map((c) => (c.top ? c : { ...c, top: true })),
    });
    if (warnIdx >= 0) {
      // Warnzeile rot hinterlegen
      const lh = fs * 1.15;
      rec({ t: "box", x: box.x + 1, y: box.y + 4 + lh * warnIdx, w: box.w - 2, h: lh, lines: [P.astro[warnIdx].slice(1)], size: fs, bg: RED, fg: "#fff", border: RED });
      ctx.fillStyle = "#e00000";
      ctx.fillRect(box.x + 1, box.y + 4 + lh * warnIdx, box.w - 2, lh);
      ctx.fillStyle = "#fff";
      ctx.font = FONT(fs, 800);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(P.astro[warnIdx].slice(1), box.x + 7, box.y + 4 + lh * (warnIdx + 0.5));
    }
  }

  // ---------------- Rechts: LZ-Detail ----------------
  onStatus("Luftbild LZ-Detail …");
  const R = P.lzDiameter / 2;
  const viewM = Math.max(180, P.lzDiameter * 4.2);
  const mppR = viewM / right.w;
  const center = geo.direct(P.tgt.lat, P.tgt.lon, P.courseTrue, viewM * 0.06);
  const projR = await drawMap(ctx, right, center, P.courseTrue, mppR, tiles);
  recPanelImage(ctx, right);
  clipR = right;
  keep = [];
  // Go around der Formation (links/rechts herum): unterste Ebene, alles andere liegt darüber
  if (P.goAround === "left" || P.goAround === "right") goAroundArrow(ctx, right, P.goAround);
  if (S("R", "obst")) drawObstacles(ctx, projR, right, P, true);
  const c = projR(P.tgt.lat, P.tgt.lon);
  const rPx = R / mppR;
  // Anflug von unten
  const inStart = geo.direct(P.tgt.lat, P.tgt.lon, P.courseTrue + 180, viewM);
  const a0 = projR(inStart.lat, inStart.lon);
  const ang = Math.atan2(c.y - a0.y, c.x - a0.x);
  const edgeIn = { x: c.x - Math.cos(ang) * rPx, y: c.y - Math.sin(ang) * rPx };
  line(ctx, a0, edgeIn, Y, 4, true);
  labelBox(ctx, `${crsTxt}\n${eteTxt}`, edgeIn.x + 34, edgeIn.y + (right.y + right.h - edgeIn.y) * 0.55, { size: 24 });
  // Abflug
  const outEnd = geo.direct(P.tgt.lat, P.tgt.lon, P.depTrue, R + viewM * 0.22);
  const o1 = projR(outEnd.lat, outEnd.lon);
  const angO = Math.atan2(o1.y - c.y, o1.x - c.x);
  line(ctx, { x: c.x + Math.cos(angO) * rPx, y: c.y + Math.sin(angO) * rPx }, o1, Y, 4, true);
  labelBox(ctx, depTxt, o1.x + 30, o1.y + 50);
  // LZ-Kreis, Hubschraubersymbol (maßstabsgetreu, Landerichtung), Beschriftung
  circle(ctx, c, rPx, { stroke: Y, width: 4 });
  const syms = await Promise.all([
    P.heli ? loadSymbol(P.heli, P.chalk || 1) : null,
    ...(P.others || []).map((o) => (o.heli ? loadSymbol(o.heli, o.chalk || 0) : null)),
  ]);
  if (syms[0] && S("R", "ownSym")) drawSymbol(ctx, syms[0], c, 0, mppR);
  else circle(ctx, c, 10, { fill: Y });
  labelBox(ctx, "TGT", c.x - rPx - 50, c.y, { anchor: "right" });
  // Weitere LZs im Detailausschnitt
  (P.others || []).forEach((o, i) => {
    const q = projR(o.lat, o.lon);
    if (!inRect(q, right)) return;
    if (S("R", "others")) circle(ctx, q, Math.max(12, rPx * 0.6), { stroke: "#ffffff", width: 3, dash: [8, 6] });
    if (S("R", "os")) otherDeparture(ctx, projR, right, o, R * 0.6 + viewM * 0.16, Math.max(12, rPx * 0.6));
    if (S("R", "syms") && syms[i + 1] && isFinite(o.courseTrue)) drawSymbol(ctx, syms[i + 1], q, o.courseTrue - P.courseTrue, mppR);
    if (S("R", "labels"))
      labelBox(ctx, `${o.name}${o.cs ? " · " + o.cs : ""}`, q.x + Math.max(12, rPx * 0.6) + 10, q.y, {
      size: 16,
      bg: "rgba(0,0,0,0.75)",
      fg: "#fff",
    });
  });
  // Abstandsmaße zu Hindernissen
  for (const cl of S("R", "clear") ? lzClearances(P, R) : []) {
    const e = projR(cl.edge.lat, cl.edge.lon),
      o = projR(cl.obj.lat, cl.obj.lon);
    if (o.x < right.x || o.x > right.x + right.w || o.y < right.y || o.y > right.y + right.h) continue;
    line(ctx, e, o, RED, 2.5, true, true);
    const dl = Math.hypot(o.x - e.x, o.y - e.y) || 1;
    const lx = o.x + ((o.x - e.x) / dl) * 40,
      ly = o.y + ((o.y - e.y) / dl) * 30;
    labelBox(ctx, `${Math.round(cl.clr)} m`, lx, ly, {
      anchor: "center",
      bg: RED,
      fg: "#fff",
      size: 20,
    });
  }
  // Maßstab
  const sb = viewM > 400 ? 100 : 50;
  const sbx = right.x + right.w - 40 - sb / mppR,
    sby = right.y + right.h - 40;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(sbx - 10, sby - 30, sb / mppR + 20, 42);
  rec({ t: "rect", x: sbx - 10, y: sby - 30, w: sb / mppR + 20, h: 42, fill: "#ffffff" });
  line(ctx, { x: sbx, y: sby - 8 }, { x: sbx, y: sby }, "#000000", 3);
  line(ctx, { x: sbx, y: sby }, { x: sbx + sb / mppR, y: sby }, "#000000", 3);
  line(ctx, { x: sbx + sb / mppR, y: sby }, { x: sbx + sb / mppR, y: sby - 8 }, "#000000", 3);
  text(ctx, `${sb} m`, sbx + sb / mppR / 2, sby - 18, { size: 16, align: "center" });
  northIndicator(ctx, right.x + 130, right.y + right.h - 70, 44, P.courseTrue);

  // Trennlinie
  clipR = null;
  recLine({ x: half, y: top }, { x: half, y: PLATE_H }, "#ffffff", 2, { dash: [10, 8] });
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(half, top);
  ctx.lineTo(half, PLATE_H);
  ctx.stroke();
  ctx.setLineDash([]);
  // Quellenangabe
  text(
    ctx,
    `${aerial ? `Luftbild: ${P.aerialName || "Google"}${basemap === "globe" ? " (3D-Globus)" : ""}` : basemap === "topo" ? "Karte: © OpenTopoMap (CC-BY-SA), © OpenStreetMap" : "Karte: © OpenStreetMap-Mitwirkende"} · Hindernisse: © OpenStreetMap · IP2TGT – nicht für reale Einsatzplanung`,
    PLATE_W - 10,
    PLATE_H - 6,
    { size: 13, weight: 400, color: "#ffffff", align: "right", baseline: "bottom" },
  );
  const capOk = (tiles.diag.capture || 0) - (tiles.diag.captureBlank || 0);
  const vector = V;
  V = null;
  return { tilesOk: tiles.ok + capOk * 1000, tilesFailed: tiles.fail, diag: tiles.diag, aerial, vector };
}
