// Briefing-Paket: Übersicht, Approach Plates und LZ-Blätter als Seiten (Canvas, weißer Grund, A4 quer).

import { assessLz, drawRose, LZ_COLORS_LEVEL } from "./lzcheck.js?v=44";
import { paintProfile, PROFILE_LEGEND_LIGHT, SIGHT_COLORS } from "./profileview.js?v=44";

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
 *                 sketch: { ip, legs: [{ x, y, color, label, dep }] } in m um den IP, notes: [{level, text}] }
 */
export function overviewPage(o) {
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
  // unten links: Skizze (Nord oben), unten rechts: Hinweise
  const h = PAGE_H - 60 - y;
  const sw = 900;
  heading(g, "Skizze (Nord oben)", M, y);
  drawSketch(g, o.sketch, M, y + 20, sw, h - 20);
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

function drawSketch(g, s, x, y, w, h) {
  g.save();
  g.strokeStyle = LINE;
  g.lineWidth = 1.5;
  g.strokeRect(x, y, w, h);
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const px = [0, ...s.legs.map((l) => l.x)],
    py = [0, ...s.legs.map((l) => l.y)];
  const x0 = Math.min(...px), x1 = Math.max(...px), y0 = Math.min(...py), y1 = Math.max(...py);
  const pad = 80;
  const k = Math.min((w - 2 * pad - 130) / Math.max(x1 - x0, 1), (h - 2 * pad) / Math.max(y1 - y0, 1));
  const X = (v) => x + (w - 130) / 2 + (v - (x0 + x1) / 2) * k,
    Y = (v) => y + h / 2 - (v - (y0 + y1) / 2) * k;
  const used = [];
  for (const l of s.legs) {
    g.strokeStyle = l.color;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(X(0), Y(0));
    g.lineTo(X(l.x), Y(l.y));
    g.stroke();
    // Abflugrichtung
    g.setLineDash([9, 7]);
    g.beginPath();
    g.moveTo(X(l.x), Y(l.y));
    g.lineTo(X(l.x) + 58 * Math.sin((l.dep * Math.PI) / 180), Y(l.y) - 58 * Math.cos((l.dep * Math.PI) / 180));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = l.color;
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(X(l.x), Y(l.y), 10, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
  }
  g.font = font(20, 700);
  for (const l of s.legs) {
    const tw = g.measureText(l.label).width;
    let tx = X(l.x) + 18, ty = Y(l.y);
    if (tx + tw > x + w - 8) tx = X(l.x) - 18 - tw;
    // Beschriftungen untereinander ausweichen lassen
    for (let n = 0; n < 40 && used.some((u) => Math.abs(u[1] - ty) < 25 && tx < u[0] + u[2] && u[0] < tx + tw); n++) ty += 13;
    used.push([tx, ty, tw]);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillRect(tx - 3, ty - 13, tw + 6, 26);
    g.fillStyle = INK;
    g.fillText(l.label, tx, ty + 1);
  }
  g.fillStyle = "#c97a00";
  g.fillRect(X(0) - 11, Y(0) - 11, 22, 22);
  g.font = font(22, 800);
  g.fillStyle = INK;
  g.fillText("IP", X(0) - 46, Y(0));
  g.restore();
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
