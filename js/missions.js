// Gespeicherte Missionen: benannte Planungen im Browser (localStorage) und als Datei (.json).
// Nichts wird an einen Server gesendet. Dateien von außen werden Feld für Feld geprüft.

const KEY = "ip2tgt.missions";
const FORMAT = "ip2tgt-mission";

// Felder der Planung (Darstellung, Schlüssel und Datenquellen gehören nicht dazu)
const NUM = {
  course: [0, 360], dist: [0, 200], agl: [1, 5000], gs: [10, 250], decel: [0.05, 20], leadIn: [0, 50],
  descRate: [0.5, 20], forestHeight: [1, 80], ipSpacing: [0, 600], plDiameter: [5, 1000], own: [0, 99], plLzIdx: [0, 99],
};
const ENUM = {
  approachMode: ["ip", "course"], courseRef: ["mag", "true"], distUnit: ["nm", "km"], profileMode: ["terrain", "level"],
  apTz: ["local", "utc"], apRef: ["ip", "lz"], plGoAround: ["", "left", "right"],
};
const TEXT = ["ip", "apDate", "apTime", "plSequence", "plAlternate", "plRemarks"];
const HELIS = ["CH53", "CH47", "H145"];

const num = (v, lo, hi, d) => {
  const x = typeof v === "number" ? v : parseFloat(v);
  return isFinite(x) ? Math.min(Math.max(x, lo), hi) : d;
};
const str = (v, n = 200) => (v == null || typeof v === "object" ? "" : String(v).slice(0, n));

/** Nur bekannte Felder mit gültigen Werten übernehmen; wirft, wenn keine LZ enthalten ist */
export function sanitize(d) {
  if (!d || typeof d !== "object" || !Array.isArray(d.lzs) || !d.lzs.length) throw new Error("keine Landezonen enthalten");
  const o = {};
  for (const [k, [lo, hi]] of Object.entries(NUM)) {
    const v = num(d[k], lo, hi, null);
    if (v != null) o[k] = v;
  }
  for (const [k, vals] of Object.entries(ENUM)) if (vals.includes(d[k])) o[k] = d[k];
  for (const k of TEXT) if (d[k] != null) o[k] = str(d[k]);
  if (o.apDate && !/^\d{4}-\d{2}-\d{2}$/.test(o.apDate)) delete o.apDate;
  if (o.apTime && !/^\d{2}:\d{2}$/.test(o.apTime)) delete o.apTime;
  if (typeof d.obstacles === "boolean") o.obstacles = d.obstacles;
  o.plShow = null;
  if (d.plShow && typeof d.plShow === "object") {
    o.plShow = {};
    for (const s of ["L", "R"])
      o.plShow[s] = Object.fromEntries(
        Object.entries(d.plShow[s] || {}).filter(([k, v]) => /^[a-zA-Z]{1,20}$/.test(k) && typeof v === "boolean"),
      );
  }
  o.lzs = d.lzs.slice(0, 40).map((l, i) => {
    l = l && typeof l === "object" ? l : {};
    return {
      name: str(l.name, 60),
      pos: str(l.pos, 80),
      heli: HELIS.includes(l.heli) ? l.heli : "CH53",
      cs: str(l.cs, 40),
      ipT: num(l.ipT, 0, 36000, 0),
      seq: num(l.seq, 0, 99, i),
      gap: l.gap === "" || l.gap == null ? "" : num(l.gap, 0, 600, ""),
      ground: num(l.ground, 0, 3600, 60),
      dep: l.dep === "" || l.dep == null ? "" : String(num(l.dep, 0, 360, "")),
      hover: l.hover === true,
      hoverFt: num(l.hoverFt, 1, 300, 10),
    };
  });
  for (const k of ["own", "plLzIdx"]) o[k] = Math.min(Math.round(o[k] || 0), o.lzs.length - 1);
  return o;
}

export function listMissions() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(l) ? l.filter((m) => m && m.id && m.data) : [];
  } catch {
    return [];
  }
}
function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    throw new Error("Der Browser-Speicher ist voll oder gesperrt.");
  }
}

/** Speichert unter dem Namen; eine vorhandene Mission gleichen Namens wird ersetzt */
export function saveMission(name, data) {
  const list = listMissions();
  const old = list.find((m) => m.name === name);
  const m = { id: old?.id || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, saved: Date.now(), data: sanitize(data) };
  write([m, ...list.filter((x) => x !== old)]);
  return m;
}
export const deleteMission = (id) => write(listMissions().filter((m) => m.id !== id));

export function exportText(list) {
  return JSON.stringify({ format: FORMAT, version: 1, missions: list.map(({ name, saved, data }) => ({ name, saved, data })) }, null, 2);
}

/** Datei einlesen und in die Liste übernehmen; gleiche Namen erhalten einen Zusatz „(2)“ */
export function importText(txt) {
  let j;
  try {
    j = JSON.parse(txt);
  } catch {
    throw new Error("keine gültige Missionsdatei");
  }
  if (j?.format !== FORMAT || !Array.isArray(j.missions) || !j.missions.length) throw new Error("keine IP2TGT-Missionsdatei");
  const parsed = j.missions.slice(0, 200).map((m) => ({ name: str(m?.name, 80).trim() || "Import", data: sanitize(m?.data) }));
  const list = listMissions();
  const added = [];
  for (const p of parsed) {
    const same = list.find((m) => m.name === p.name && JSON.stringify(m.data) === JSON.stringify(p.data));
    if (same) {
      added.push(same);
      continue;
    }
    let name = p.name;
    for (let k = 2; list.some((m) => m.name === name); k++) name = `${p.name} (${k})`;
    const m = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, saved: Date.now(), data: p.data };
    list.unshift(m);
    added.push(m);
  }
  write(list);
  return added;
}
