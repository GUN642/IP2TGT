// LZ-Analyse: Hangneigung, Platz für das Muster, nächstes Hindernis und freie An-/Abflugsektoren.
// Reine Berechnung aus Geländehöhen und OSM-Hindernissen + Zeichnung der Sektorrose auf ein Canvas.
// Alle Schwellen sind Richtwerte zur Planung, keine Grenzwerte aus einem Flughandbuch.

const DEG = Math.PI / 180;
const FT = 0.3048;
const KY = 111195; // m je Grad Breite (Kugel 6371 km)

/** Gesamtlänge mit drehenden Rotoren (m), wie die 3D-Modelle */
export const HELI_LEN = { CH53: 26.9, CH47: 30.1, H145: 13.6 };

export const DIRS = 72; // Richtungen (5°-Schritte)
const RANGE = 1000; // m Umkreis für Hindernisse und Gelände
const FREE = 1 / 10, // flacher als 1:10 = frei
  STEEP = 1 / 5; // steiler als 1:5 = sehr steil

const norm = (a) => ((a % 360) + 360) % 360;
export const gradeOf = (tan) => (tan <= FREE ? "good" : tan <= STEEP ? "warn" : "bad");
/** Verhältnis Höhe : Abstand als Text, z. B. "1:7" */
export const ratioTxt = (tan) => (tan < 1 / 50 ? "frei" : `1:${(1 / tan).toFixed(1 / tan < 9.95 ? 1 : 0).replace(".", ",")}`);

function frame(ref) {
  const kx = KY * Math.cos(ref.lat * DEG);
  return {
    to: (lat, lon) => [(lon - ref.lon) * kx, (lat - ref.lat) * KY],
    from: (x, y) => ({ lat: ref.lat + y / KY, lon: ref.lon + x / kx }),
  };
}

/** Ausgleichsebene z = a·x + b·y + c (kleinste Quadrate) */
function plane(pts) {
  let sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  const n = pts.length;
  for (const [x, y, z] of pts) {
    sx += x; sy += y; sz += z;
    sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z;
  }
  sxx -= (sx * sx) / n; syy -= (sy * sy) / n; sxy -= (sx * sy) / n;
  sxz -= (sx * sz) / n; syz -= (sy * sz) / n;
  const det = sxx * syy - sxy * sxy || 1;
  const a = (sxz * syy - syz * sxy) / det,
    b = (syz * sxx - sxz * sxy) / det;
  return { a, b, c: (sz - a * sx - b * sy) / n };
}

/** OSM-Hindernisse als Punkte {x, y, h, kind, label, est} im Umkreis */
function obstaclePoints(f, ob) {
  const out = [];
  const add = (x, y, h, kind, label, est) => {
    if (h >= 1 && Math.hypot(x, y) <= RANGE) out.push({ x, y, h, kind, label, est: !!est });
  };
  const edge = (a, b, step, cb) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i <= n; i++) cb(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, i / n);
  };
  for (const b of ob.buildings || []) {
    const ring = b.ring.map(([la, lo]) => f.to(la, lo));
    if (!ring.length || Math.hypot(...ring[0]) > RANGE + 300) continue;
    ring.forEach((p, i) => edge(p, ring[(i + 1) % ring.length], 8, (x, y) => add(x, y, b.height, "bld", "Gebäude", true)));
    // LZ-Mitte liegt im Gebäude
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > 0 !== yj > 0 && 0 < ((xj - xi) * -yi) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) add(0, 0, b.height, "bld", "Gebäude", true);
  }
  for (const t of ob.lzTrees || []) {
    const [x, y] = f.to(t.lat, t.lon);
    const d = Math.hypot(x, y) || 1;
    const k = Math.max(0, d - t.h * (t.conifer ? 0.18 : 0.3)) / d; // Kronenrand
    add(x * k, y * k, t.h, "tree", "Baum/Wald", true);
  }
  for (const t of ob.towers || []) add(...f.to(t.lat, t.lon), t.h, "mast", "Leitungsmast", t.est);
  for (const t of ob.points || []) add(...f.to(t.lat, t.lon), t.h, "mast", t.label || "Mast", t.est);
  for (const s of ob.spans || [])
    edge(f.to(s.a.lat, s.a.lon), f.to(s.b.lat, s.b.lon), 12, (x, y, u) =>
      add(x, y, (s.a.h || 0) * (1 - u) + (s.b.h || 0) * u, "wire", "Leitung", s.a.est || s.b.est),
    );
  return out;
}

/**
 * o: { tgt, D (LZ-Durchmesser m), len (Gesamtlänge m), courseTrue, depTrue,
 *      obstacles (wie Approach Plate), sample(pts) -> Promise<Höhen m> }
 */
export async function analyzeLz(o) {
  const f = frame(o.tgt);
  const R = Math.max(5, o.D / 2);
  const obst = obstaclePoints(f, o.obstacles || {});

  // Geländepunkte: Raster in der LZ (mind. 30 m Radius, feiner als das Höhenmodell bringt nichts)
  const Rs = Math.max(R, 30);
  const lzPts = [];
  for (let x = -Rs; x <= Rs + 0.1; x += Rs / 4)
    for (let y = -Rs; y <= Rs + 0.1; y += Rs / 4) if (Math.hypot(x, y) <= Rs + 0.1) lzPts.push([x, y]);
  // Strahlen für den Geländehorizont
  const rays = [];
  for (let i = 0; i < DIRS; i++) {
    const a = (i * 360) / DIRS;
    for (let d = Math.max(60, Rs); d <= RANGE; d += 30) rays.push([d * Math.sin(a * DEG), d * Math.cos(a * DEG), i, d]);
  }
  const all = [...lzPts, ...rays, ...obst.map((p) => [p.x, p.y])];
  const z = await o.sample(all.map(([x, y]) => f.from(x, y)));
  if (z.slice(0, lzPts.length).some((v) => !isFinite(v))) throw new Error("Geländehöhen an der LZ nicht verfügbar");

  // ---- Hangneigung ----
  const pl = plane(lzPts.map(([x, y], i) => [x, y, z[i]]));
  const pct = Math.hypot(pl.a, pl.b) * 100;
  const c = o.courseTrue * DEG;
  const slope = {
    pct,
    deg: Math.atan(pct / 100) / DEG,
    downTrue: norm(Math.atan2(-pl.a, -pl.b) / DEG), // Richtung hangabwärts
    along: (pl.a * Math.sin(c) + pl.b * Math.cos(c)) * 100, // + = steigt in Landerichtung
    right: (pl.a * Math.cos(c) - pl.b * Math.sin(c)) * 100, // + = steigt nach rechts
    level: pct < 7 ? "good" : pct <= 15 ? "warn" : "bad",
  };
  const elev = pl.c;

  // ---- Hindernisse: Oberkante über der LZ, Abstand, Richtung ----
  const zo = lzPts.length + rays.length;
  obst.forEach((p, i) => {
    p.d = Math.hypot(p.x, p.y);
    p.az = norm(Math.atan2(p.x, p.y) / DEG);
    p.top = (isFinite(z[zo + i]) ? z[zo + i] : elev) + p.h - elev;
  });
  const near = obst.reduce((m, p) => (!m || p.d < m.d ? p : m), null);
  const freeD = near ? near.d * 2 : Infinity;

  // ---- Platz für das Muster ----
  const useD = Math.min(o.D, freeD);
  const factor = Math.round((useD / o.len) * 10) / 10; // wie angezeigt bewerten
  const size = { D: o.D, freeD, near, factor, len: o.len, level: factor >= 2 ? "good" : factor >= 1.5 ? "warn" : "bad" };

  // ---- Sektoren: höchstes Hindernis je Richtung im Flugkorridor (Verhältnis Höhe : Abstand) ----
  const half = o.len / 2 + 8; // halbe Korridorbreite, weitet sich mit 5 % auf
  const sectors = Array.from({ length: DIRS }, (_, i) => ({ az: (i * 360) / DIRS, tan: 0, by: null }));
  const put = (s, tan, by) => {
    if (tan > s.tan) {
      s.tan = tan;
      s.by = by;
    }
  };
  rays.forEach(([, , i, d], k) => {
    const h = z[lzPts.length + k] - elev;
    if (h > 0) put(sectors[i], h / d, { kind: "terrain", label: "Gelände", d, top: h });
  });
  for (const p of obst) {
    if (p.top <= 0) continue;
    for (const s of sectors) {
      const da = (p.az - s.az) * DEG;
      const lon = p.d * Math.cos(da),
        lat = Math.abs(p.d * Math.sin(da));
      if (p.d > 1 && (lon <= 0 || lat > half + 0.05 * lon)) continue;
      put(s, p.top / Math.max(p.d, 1), p);
    }
  }
  for (const s of sectors) s.level = gradeOf(s.tan);
  const at = (az) => sectors[Math.round(norm(az) / (360 / DIRS)) % DIRS];
  const approach = at(o.courseTrue + 180),
    departure = at(o.depTrue);

  // ---- Günstigste Kurse: Anflug und Abflug geradeaus auf demselben Kurs ----
  const turn = (x) => Math.abs(norm(x - o.courseTrue + 180) - 180);
  const cand = sectors
    .map((s) => ({ course: s.az, app: at(s.az + 180), dep: s }))
    .map((x) => ({ ...x, tan: Math.max(x.app.tan, x.dep.tan) }))
    // annähernd gleich gute Kurse: der dem geplanten Anflug nächste zuerst
    .sort((a, b) => Math.round(a.tan / 0.02) - Math.round(b.tan / 0.02) || turn(a.course) - turn(b.course));
  const best = [];
  for (const x of cand) {
    if (best.length >= 3) break;
    if (best.every((y) => Math.abs(norm(x.course - y.course + 180) - 180) >= 40)) best.push(x);
  }
  // zusammenhängende Kursbereiche, in denen An- bzw. Abflug frei ist (flacher 1:10)
  const freeRanges = (sec) => {
    const ok = sectors.map((s) => sec(s.az).level === "good");
    if (ok.every(Boolean)) return "all";
    const out = [];
    const st = 360 / DIRS;
    for (let i = 0; i < DIRS; i++) {
      if (!ok[i] || ok[(i + DIRS - 1) % DIRS]) continue;
      let n = 1;
      while (ok[(i + n) % DIRS]) n++;
      if (n >= 3) out.push([i * st, (i + n - 1) * st]);
    }
    return out;
  };
  const freeApp = freeRanges((c) => at(c + 180)),
    freeDep = freeRanges(at);
  return { freeApp, freeDep, D: o.D, elev, slope, size, sectors, approach, departure, best, allFree: sectors.every((s) => s.level === "good"), obst };
}

/** Obstacle-Text, z. B. "Baum/Wald ~72 ft, 85 m, 040°M" */
export function obstTxt(p, variation = 0) {
  if (!p) return "";
  const az = p.az == null ? "" : `, ${String(Math.round(norm(p.az - variation)) % 360).padStart(3, "0")}°M`;
  return `${p.label} ${p.est ? "~" : ""}${Math.round((p.h ?? p.top) / FT)} ft, ${Math.round(p.d)} m${az}`;
}

/** Bewertung als Liste {level, title, text} */
export function assessLz(a, o) {
  const v = o.variation || 0;
  const de = (x, n = 0) => x.toFixed(n).replace(".", ",");
  const crs = (t) => `${String(Math.round(norm(t - v)) % 360).padStart(3, "0")}°M`;
  const items = [];
  const s = a.slope;
  const side = (x, p, n) => (Math.abs(x) < 1 ? null : `${de(Math.abs(x))} % ${x > 0 ? p : n}`);
  const rel = [side(s.along, "ansteigend in Landerichtung", "abfallend in Landerichtung"), side(s.right, "Hang rechts höher", "Hang links höher")].filter(Boolean);
  items.push({
    level: s.level,
    title: `Hangneigung ${de(s.pct)} % (${de(s.deg, 1)}°)`,
    text: s.pct < 1 ? "praktisch eben" : `fällt ab nach ${crs(s.downTrue)}${rel.length ? ` · ${rel.join(", ")}` : ""}`,
  });
  const z = a.size;
  items.push({
    level: z.level,
    title: `Platz für ${o.heliName}: ${de(z.factor, 1)} × Gesamtlänge`,
    text: `LZ-Ø ${Math.round(z.D)} m${z.freeD < z.D ? `, hindernisfrei nur ${Math.round(z.freeD)} m` : ""} · Länge mit Rotoren ${de(z.len, 1)} m · Richtwert ≥ 2 ×`,
  });
  items.push(
    z.near
      ? { level: z.freeD < z.D ? "bad" : "good", title: "Nächstes Hindernis", text: `${obstTxt(z.near, v)}${z.freeD < z.D ? " – ragt in den LZ-Kreis" : ""}` }
      : { level: "good", title: "Nächstes Hindernis", text: "keine Hindernisse im Umkreis erfasst" },
  );
  for (const [name, sec, t] of [["Anflug", a.approach, o.courseTrue], ["Abflug", a.departure, o.depTrue]])
    items.push({
      level: sec.level,
      title: `${name} ${crs(t)}: ${sec.tan < 1 / 50 ? "frei" : `Hindernisverhältnis ${ratioTxt(sec.tan)}`}`,
      text: sec.by && sec.tan >= 1 / 50 ? obstTxt(sec.by.kind === "terrain" ? { ...sec.by, az: null } : sec.by, v) : "kein maßgebendes Hindernis",
    });
  if (a.allFree) items.push({ level: "info", title: "Freie Kurse (flacher 1:10)", text: "An- und Abflug aus allen Richtungen frei" });
  else {
    const rng = (r) => (r === "all" ? "alle Kurse" : r.length ? r.map(([x, y]) => `${crs(x).slice(0, 3)}–${crs(y)}`).join(", ") : "keine");
    items.push({ level: "info", title: "Freie Kurse (flacher 1:10)", text: `Anflug ${rng(a.freeApp)} · Abflug ${rng(a.freeDep)}` });
    const usable = a.best.filter((b) => b.tan <= STEEP);
    items.push({
      level: "info",
      title: "Günstigste Kurse für An- und Abflug geradeaus",
      text: usable.length
        ? usable.map((b) => `${crs(b.course)} (${ratioTxt(b.tan)})`).join(" · ")
        : `in keiner Richtung beides flacher als 1:5 – am ehesten ${crs(a.best[0].course)} (${ratioTxt(a.best[0].tan)})`,
    });
  }
  return items;
}

const COL = { good: "#2fbf71", warn: "#f0a92e", bad: "#e5484d" };
const KIND = { bld: "#8b97a6", tree: "#2f9e4f", mast: "#e5484d", wire: "#ff8c2e" };

/** Sektorrose (Nord oben) in das Quadrat x, y, size zeichnen */
export function drawRose(ctx, x, y, size, a, o) {
  const ink = o.light ? "#1a222b" : "#e8edf2";
  const faint = o.light ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.18)";
  const cx = x + size / 2, cy = y + size / 2;
  const fs = size * 0.034;
  const Ro = size * 0.43, Ri = Ro * 0.86, Rm = Ri * 0.97;
  const viewR = Math.max(100, a.D * 1.4); // dargestellter Umkreis (m)
  const k = Rm / viewR;
  const P = (az, r) => [cx + r * Math.sin(az * DEG), cy - r * Math.cos(az * DEG)];
  const font = (s, w = 700) => `${w} ${s}px Inter, Arial, sans-serif`;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Umgebung maßstäblich
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Rm, 0, 2 * Math.PI);
  ctx.fillStyle = o.light ? "#f2f4f6" : "rgba(255,255,255,0.04)";
  ctx.fill();
  ctx.clip();
  for (const p of a.obst) {
    if (p.d > viewR + 10) continue;
    ctx.fillStyle = KIND[p.kind];
    ctx.beginPath();
    ctx.arc(cx + p.x * k, cy - p.y * k, Math.max(1.6, size * (p.kind === "mast" ? 0.009 : 0.005)), 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
  // Sektorring
  const half = 180 / DIRS;
  for (const s of a.sectors) {
    ctx.beginPath();
    ctx.arc(cx, cy, Ro, (s.az - half - 90) * DEG, (s.az + half - 90) * DEG);
    ctx.arc(cx, cy, Ri, (s.az + half - 90) * DEG, (s.az - half - 90) * DEG, true);
    ctx.closePath();
    ctx.fillStyle = COL[s.level];
    ctx.fill();
  }
  // LZ-Kreis
  ctx.strokeStyle = o.light ? "#c79a00" : "#ffd23f";
  ctx.lineWidth = size * 0.006;
  ctx.beginPath();
  ctx.arc(cx, cy, (a.D / 2) * k, 0, 2 * Math.PI);
  ctx.stroke();
  // hindernisfreier Kreis, wenn kleiner als die LZ
  if (a.size.freeD < a.D) {
    ctx.strokeStyle = COL.bad;
    ctx.setLineDash([size * 0.012, size * 0.01]);
    ctx.beginPath();
    ctx.arc(cx, cy, (a.size.freeD / 2) * k, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Länge des Musters in Landerichtung
  ctx.strokeStyle = ink;
  ctx.lineWidth = size * 0.01;
  ctx.beginPath();
  ctx.moveTo(...P(o.courseTrue, (a.size.len / 2) * k));
  ctx.lineTo(...P(o.courseTrue + 180, (a.size.len / 2) * k));
  ctx.stroke();
  // An- und Abflugpfeil
  const arrow = (az, r1, r2, col) => {
    const [x1, y1] = P(az, r1), [x2, y2] = P(az, r2);
    const an = Math.atan2(y2 - y1, x2 - x1), h = size * 0.03;
    ctx.strokeStyle = ctx.fillStyle = col;
    ctx.lineWidth = size * 0.01;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(an) * h * 0.8, y2 - Math.sin(an) * h * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - h * Math.cos(an - 0.45), y2 - h * Math.sin(an - 0.45));
    ctx.lineTo(x2 - h * Math.cos(an + 0.45), y2 - h * Math.sin(an + 0.45));
    ctx.fill();
  };
  const r0 = Math.min((a.D / 2) * k, Rm * 0.7);
  arrow(o.courseTrue + 180, Rm * 0.97, r0, o.light ? "#0b7a4b" : "#42e3a0");
  arrow(o.depTrue, r0, Rm * 0.97, o.light ? "#1f6fb2" : "#5cc8ff");
  // Hangrichtung
  if (a.slope.pct >= 1) {
    ctx.fillStyle = ink;
    ctx.font = font(fs * 0.95);
    const az = a.slope.downTrue;
    // Beschriftung neben dem Muster, damit sie die Pfeile nicht verdeckt
    ctx.fillText(`Hang ${Math.round(a.slope.pct)} %`, cx, cy + size * 0.07);
    const w = size * 0.06;
    const c0 = [cx, cy + size * 0.115];
    const dx = Math.sin(az * DEG) * w * 0.5, dy = -Math.cos(az * DEG) * w * 0.5;
    ctx.strokeStyle = ink;
    ctx.lineWidth = size * 0.005;
    ctx.beginPath();
    ctx.moveTo(c0[0] - dx, c0[1] - dy);
    ctx.lineTo(c0[0] + dx, c0[1] + dy);
    ctx.stroke();
    const an = Math.atan2(dy, dx), h = size * 0.018;
    ctx.beginPath();
    ctx.moveTo(c0[0] + dx, c0[1] + dy);
    ctx.lineTo(c0[0] + dx - h * Math.cos(an - 0.5), c0[1] + dy - h * Math.sin(an - 0.5));
    ctx.lineTo(c0[0] + dx - h * Math.cos(an + 0.5), c0[1] + dy - h * Math.sin(an + 0.5));
    ctx.fill();
  }
  // Himmelsrichtungen, Maßstab
  ctx.fillStyle = ink;
  ctx.font = font(fs * 1.15, 800);
  for (const [t, az] of [["N", 0], ["O", 90], ["S", 180], ["W", 270]]) ctx.fillText(t, ...P(az, Ro + size * 0.035));
  ctx.strokeStyle = faint;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, Rm, 0, 2 * Math.PI);
  ctx.stroke();
  const sb = viewR > 160 ? 100 : 50;
  const sx = x + size * 0.03, sy = y + size * 0.97;
  ctx.strokeStyle = ink;
  ctx.lineWidth = size * 0.005;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy); ctx.lineTo(sx + sb * k, sy); ctx.lineTo(sx + sb * k, sy - 5);
  ctx.stroke();
  ctx.font = font(fs * 0.9);
  ctx.fillText(`${sb} m`, sx + (sb * k) / 2, sy - size * 0.025);
  ctx.restore();
}
export const LZ_COLORS_LEVEL = COL;
