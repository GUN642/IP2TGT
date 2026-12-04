// Export der Target Approach Plate als bearbeitbare PowerPoint-Datei (.pptx):
// Kopfzeile als Tabelle, Kartenausschnitte als Bilder, alle Linien, Kreise, Beschriftungen und
// Hubschraubersymbole als einzelne, verschieb- und änderbare Objekte.

import { PLATE_W, PLATE_H } from "./plate.js?v=31";

const LIB = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
let libP = null;
function loadLib() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  if (!libP)
    libP = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = LIB;
      s.onload = () => (window.PptxGenJS ? resolve(window.PptxGenJS) : reject(new Error("PowerPoint-Bibliothek fehlt")));
      s.onerror = () => {
        libP = null;
        reject(new Error("PowerPoint-Bibliothek konnte nicht geladen werden"));
      };
      document.head.appendChild(s);
    });
  return libP;
}

// Folie 13,333 × 9,333 in (Seitenverhältnis der Plate 2000 × 1400 px)
const SLIDE_W = 13.333;
const K = SLIDE_W / PLATE_W; // Zoll je Plate-Pixel
const SLIDE_H = PLATE_H * K;
const PT = K * 72; // Punkt je Plate-Pixel
const inch = (px) => +(px * K).toFixed(4);

/** CSS-Farbe -> {color: "RRGGBB", transparency: 0..100} */
function col(c) {
  if (!c) return null;
  let m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return { color: m[1].split("").map((x) => x + x).join("").toUpperCase(), transparency: 0 };
  m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return { color: m[1].toUpperCase(), transparency: 0 };
  m = /^rgba?\(([^)]+)\)$/i.exec(c);
  if (m) {
    const [r, g, b, a = 1] = m[1].split(",").map((x) => parseFloat(x));
    const hex = [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
    return { color: hex, transparency: Math.round((1 - a) * 100) };
  }
  return { color: "000000", transparency: 0 };
}
const lineOpt = (c, w, dash) => {
  const k = col(c);
  return { color: k.color, transparency: k.transparency, width: Math.max(0.5, +(w * PT).toFixed(2)), dashType: dash ? "dash" : "solid" };
};
const fillOpt = (c) => {
  const k = col(c);
  return { color: k.color, transparency: k.transparency };
};

async function srcToData(src) {
  const r = await fetch(src);
  const b = await r.blob();
  return new Promise((res) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.readAsDataURL(b);
  });
}

/** items: von renderPlate aufgezeichnete Elemente; name: Dateiname ohne Endung */
export async function exportPlatePptx(items, name = "TAP") {
  const PptxGenJS = await loadLib();
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "TAP", width: SLIDE_W, height: SLIDE_H });
  pptx.layout = "TAP";
  pptx.title = name;
  const slide = pptx.addSlide();
  slide.background = { color: "FFFFFF" };
  const S = pptx.ShapeType;

  for (const it of items) {
    if (it.t === "img") {
      const data = it.data || (await srcToData(it.src));
      slide.addImage({
        data,
        x: inch(it.x),
        y: inch(it.y),
        w: inch(it.w),
        h: inch(it.h),
        rotate: it.rot ? ((it.rot % 360) + 360) % 360 : undefined,
        altText: it.name || "",
      });
    } else if (it.t === "line") {
      const x = Math.min(it.a.x, it.b.x),
        y = Math.min(it.a.y, it.b.y);
      const lo = lineOpt(it.color, it.width, it.dash);
      if (it.head) lo.endArrowType = "triangle";
      if (it.tail) lo.beginArrowType = "triangle";
      slide.addShape(S.line, {
        x: inch(x),
        y: inch(y),
        w: inch(Math.abs(it.b.x - it.a.x)),
        h: inch(Math.abs(it.b.y - it.a.y)),
        // Standardlinie läuft links oben -> rechts unten; Spiegeln ergibt die anderen Richtungen
        flipH: it.b.x < it.a.x || undefined,
        flipV: it.b.y < it.a.y || undefined,
        line: lo,
      });
    } else if (it.t === "path") {
      // gebogene Linie (z. B. Go-around-Pfeil) als Freihandform mit Pfeilspitze
      const xs = it.pts.map((p) => p.x),
        ys = it.pts.map((p) => p.y);
      const x0 = Math.min(...xs),
        y0 = Math.min(...ys);
      const lo = lineOpt(it.color, it.width, false);
      if (it.head) lo.endArrowType = "triangle";
      slide.addShape(S.custGeom, {
        x: inch(x0),
        y: inch(y0),
        w: Math.max(0.01, inch(Math.max(...xs) - x0)),
        h: Math.max(0.01, inch(Math.max(...ys) - y0)),
        points: it.pts.map((p) => ({ x: inch(p.x - x0), y: inch(p.y - y0) })),
        fill: { type: "none" },
        line: lo,
        altText: it.name || "",
      });
    } else if (it.t === "ellipse" || it.t === "rect") {
      slide.addShape(it.t === "ellipse" ? S.ellipse : S.rect, {
        x: inch(it.x),
        y: inch(it.y),
        w: inch(it.w),
        h: inch(it.h),
        fill: it.fill ? fillOpt(it.fill) : { type: "none" },
        line: it.stroke ? lineOpt(it.stroke, it.width || 2, it.dash) : { type: "none" },
      });
    } else if (it.t === "box") {
      slide.addText(it.lines.join("\n"), {
        x: inch(it.x),
        y: inch(it.y),
        w: inch(it.w) + 0.04,
        h: inch(it.h),
        fontFace: "Arial",
        fontSize: +(it.size * PT).toFixed(1),
        bold: true,
        color: col(it.fg).color,
        fill: fillOpt(it.bg),
        line: { color: col(it.border).color, width: 0.75 },
        margin: [1, 3, 1, 3],
        valign: "middle",
        lineSpacingMultiple: 0.95,
        fit: "none",
        wrap: false,
      });
    } else if (it.t === "text") {
      slide.addText(it.s, {
        x: inch(it.x),
        y: inch(it.y),
        w: inch(it.w) + 0.04,
        h: inch(it.h),
        fontFace: "Arial",
        fontSize: +(it.size * PT).toFixed(1),
        bold: it.bold,
        color: col(it.color).color,
        align: it.align === "center" ? "center" : it.align === "right" ? "right" : "left",
        margin: 0,
        valign: "middle",
        wrap: false,
      });
    } else if (it.t === "table") {
      const head = it.cols.map((c) => ({
        text: c.title,
        options: { bold: true, color: "FFFFFF", fill: { color: "7F7F7F" }, fontSize: +(15 * PT).toFixed(1), align: "center" },
      }));
      const vals = it.cols.map((c) => ({
        text: c.val,
        options: { bold: true, color: "000000", fill: { color: "EFEFE8" }, fontSize: +(22 * PT).toFixed(1), align: "center" },
      }));
      slide.addTable([head, vals], {
        x: 0,
        y: inch(it.y),
        w: SLIDE_W,
        colW: it.cols.map((c) => inch(c.w)),
        rowH: [inch(it.hh), inch(it.vh)],
        fontFace: "Arial",
        valign: "middle",
        margin: 0.02,
        border: { type: "solid", color: "333333", pt: 0.75 },
      });
    }
  }
  await pptx.writeFile({ fileName: `${name}.pptx` });
}
