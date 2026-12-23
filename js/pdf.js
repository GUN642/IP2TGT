// Kleiner PDF-Schreiber ohne Bibliothek: eine JPEG-Seite je Blatt, A4 quer.

const W = 841.89,
  H = 595.28,
  M = 14; // Punkt

/** pages: [{ jpeg: Uint8Array, w, h }] -> Blob */
export function makePdf(pages, title = "") {
  const enc = new TextEncoder();
  const parts = [];
  let len = 0;
  const off = [];
  const put = (x) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    parts.push(b);
    len += b.length;
  };
  const obj = (n, body) => {
    off[n] = len;
    put(`${n} 0 obj\n`);
    for (const b of [].concat(body)) put(b);
    put("\nendobj\n");
  };
  // Titel als UTF-16BE (Umlaute)
  let hex = "FEFF";
  for (let i = 0; i < title.length; i++) hex += title.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  put("%PDF-1.4\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const id = (i) => 4 + i * 3; // Seite, Inhalt, Bild
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${id(i)} 0 R`).join(" ")}] >>`);
  obj(3, `<< /Title <${hex}> /Producer (IP2TGT) >>`);
  pages.forEach((p, i) => {
    const n = id(i);
    const k = Math.min((W - 2 * M) / p.w, (H - 2 * M) / p.h);
    const w = p.w * k,
      h = p.h * k;
    const c = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W - w) / 2).toFixed(2)} ${((H - h) / 2).toFixed(2)} cm /I Do Q`;
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    obj(n + 2, [
      `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      p.jpeg,
      "\nendstream",
    ]);
  });
  const xref = len;
  const n = off.length;
  put(`xref\n0 ${n}\n0000000000 65535 f \n`);
  for (let i = 1; i < n; i++) put(`${String(off[i]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
