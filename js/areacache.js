// Planungsgebiet speichern: OSM-Daten (Gebäude, Hindernisse, Wald) für ein ganzes Rechteck sowie
// Luftbild- und Geländekacheln entlang der Routen werden einmal geladen und dauerhaft im Browser
// abgelegt. Danach kommen Änderungen innerhalb des Gebiets ohne erneuten Download aus (auch bei
// langsamer oder fehlender Verbindung). Der Service Worker liefert die Kacheln aus dem Speicher.

import { overpassQuery, buildingAreaQuery } from "./buildings.js?v=28";
import { obstacleAreaQuery } from "./obstacles.js?v=28";

const IDX_KEY = "ip2tgt.areas";
const PREFIX = "ip2tgt-area-";
const DATA_URL = (id, kind) => `https://cache.ip2tgt/area/${id}/${kind}.json`;
const ESRI = (z, x, y) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const TERRARIUM = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const DEG = Math.PI / 180;

function readIdx() {
  try {
    return JSON.parse(localStorage.getItem(IDX_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeIdx(list) {
  try {
    localStorage.setItem(IDX_KEY, JSON.stringify(list));
  } catch {}
}

export const listAreas = () => readIdx();

/** Gespeichertes Gebiet, das das Rechteck bb [s, w, n, e] vollständig enthält */
export function findArea(bb) {
  if (!window.caches) return null;
  return (
    readIdx().find((a) => a.osm && a.bb[0] <= bb[0] && a.bb[1] <= bb[1] && a.bb[2] >= bb[2] && a.bb[3] >= bb[3]) ||
    null
  );
}

const mem = new Map();
/** OSM-Daten eines gespeicherten Gebiets: kind = "buildings" | "obstacles" */
export function areaData(area, kind) {
  const k = area.id + kind;
  if (!mem.has(k)) {
    const p = caches
      .open(PREFIX + area.id)
      .then((c) => c.match(DATA_URL(area.id, kind)))
      .then((r) => {
        if (!r) throw new Error("Gebietsdaten fehlen");
        return r.json();
      });
    mem.set(k, p);
    p.catch(() => mem.delete(k));
  }
  return mem.get(k);
}

export async function deleteArea(id) {
  writeIdx(readIdx().filter((a) => a.id !== id));
  for (const k of [...mem.keys()]) if (k.startsWith(id)) mem.delete(k);
  try {
    await caches.delete(PREFIX + id);
  } catch {}
}

// ---------------------------------------------------------------------------
// Kachelauswahl
// ---------------------------------------------------------------------------

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = lat * DEG;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/** Kacheln der Zoomstufe z im Umkreis r (m) um die Punkte */
function tilesNear(points, z, r, out) {
  for (const p of points) {
    const dLat = r / 111320,
      dLon = r / (111320 * Math.cos(p.lat * DEG));
    const x0 = lon2x(p.lon - dLon, z),
      x1 = lon2x(p.lon + dLon, z);
    const y0 = lat2y(p.lat + dLat, z),
      y1 = lat2y(p.lat - dLat, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.add(`${z}/${x}/${y}`);
  }
}

/** Punkte entlang der Routen ausdünnen (Abstand ≥ step m) */
function thin(route, step) {
  const out = [];
  let last = null;
  for (const p of route) {
    if (!last || Math.hypot((p.lat - last.lat) * 111320, (p.lon - last.lon) * 111320 * Math.cos(p.lat * DEG)) >= step) {
      out.push(p);
      last = p;
    }
  }
  if (route.length) out.push(route[route.length - 1]);
  return out;
}

function tileList(bb, routes, lzs, opts) {
  const pts = routes.flatMap((r) => thin(r, 60));
  const corners = [
    { lat: bb[0], lon: bb[1] },
    { lat: bb[2], lon: bb[3] },
  ];
  const img = new Set();
  // Übersicht: ganzes Gebiet bis z12, entlang der Routen zunehmend schmaler bis z18, an den LZs bis z19
  for (let z = 8; z <= 12; z++) {
    const x0 = lon2x(corners[0].lon, z),
      x1 = lon2x(corners[1].lon, z),
      y0 = lat2y(corners[1].lat, z),
      y1 = lat2y(corners[0].lat, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) img.add(`${z}/${x}/${y}`);
  }
  const R = { 13: 2500, 14: 1800, 15: 1200, 16: 700, 17: 350, 18: 150 };
  for (const [z, r] of Object.entries(R)) tilesNear(pts, +z, r, img);
  tilesNear(lzs, 18, 500, img);
  if (opts.maxZoom >= 19) tilesNear(lzs, 19, 300, img);
  const ter = new Set();
  for (let z = 8; z <= 11; z++) tilesNear(corners, z, 0, ter);
  for (let z = 10; z <= 15; z++) tilesNear(pts, z, z >= 14 ? 1200 : 3000, ter);
  return { img: [...img], ter: [...ter] };
}

export function estimateTiles(bb, routes, lzs, opts = {}) {
  const t = tileList(bb, routes, lzs, { maxZoom: 19, ...opts });
  return { imagery: t.img.length, terrain: t.ter.length };
}

/**
 * Lädt das Planungsgebiet herunter und speichert es.
 * bb: [s, w, n, e]; routes: [[{lat, lon}]] (dichte Routenpunkte); lzs: [{lat, lon}]
 * opts: { imagery: true (Esri), terrain: true (AWS), osm: true, sampleIon(points) -> Promise (Cesium World Terrain),
 *         onProgress(text), signal (AbortSignal), name }
 */
export async function saveArea(bb, routes, lzs, opts) {
  const id = Date.now().toString(36);
  const cache = await caches.open(PREFIX + id);
  const stat = { imagery: 0, terrain: 0, failed: 0, bytes: 0, osm: false, buildings: 0, obstacles: 0 };
  const report = opts.onProgress || (() => {});
  const aborted = () => opts.signal?.aborted;
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {}
  let entry = { id, bb, saved: Date.now(), name: opts.name || "", osm: false, stat };
  const commit = () => {
    const list = readIdx().filter((a) => a.id !== id);
    list.unshift(entry);
    writeIdx(list);
    opts.onCommit?.();
  };

  // 1) OSM-Daten für das ganze Rechteck
  if (opts.osm !== false) {
    const put = async (kind, data) => {
      const body = JSON.stringify(data);
      stat.bytes += body.length;
      await cache.put(DATA_URL(id, kind), new Response(body, { headers: { "content-type": "application/json" } }));
    };
    report("OSM: Hindernisse, Leitungen und Wald im Gebiet …");
    const obst = await overpassQuery(obstacleAreaQuery(bb), (h) => report(`OSM: Hindernisse und Wald (${h}) …`), 180000, {
      store: false,
    });
    if (aborted()) throw new DOMException("abgebrochen", "AbortError");
    stat.obstacles = (obst.elements || []).length;
    await put("obstacles", obst);
    report("OSM: Gebäude im Gebiet …");
    const bld = await overpassQuery(buildingAreaQuery(bb), (h) => report(`OSM: Gebäude (${h}) …`), 180000, {
      store: false,
    });
    if (aborted()) throw new DOMException("abgebrochen", "AbortError");
    stat.buildings = (bld.elements || []).length;
    await put("buildings", bld);
    entry.osm = true;
    commit(); // OSM-Teil ist ab jetzt nutzbar, auch wenn die Kacheln noch laden
  }

  // 2) Luftbild- und Geländekacheln
  const t = tileList(bb, routes, lzs, { maxZoom: 19 });
  const jobs = [];
  if (opts.imagery !== false) for (const k of t.img) jobs.push(["imagery", ESRI(...k.split("/").map(Number))]);
  if (opts.terrain !== false) for (const k of t.ter) jobs.push(["terrain", TERRARIUM(...k.split("/").map(Number))]);
  let done = 0;
  const total = jobs.length;
  let lastReport = 0;
  const worker = async () => {
    while (jobs.length && !aborted()) {
      const [kind, url] = jobs.shift();
      try {
        let res = await cache.match(url);
        if (!res) {
          const r = await fetch(url, { mode: "cors", signal: opts.signal });
          if (!r.ok) throw new Error(r.status);
          const buf = await r.arrayBuffer();
          stat.bytes += buf.byteLength;
          await cache.put(url, new Response(buf, { headers: { "content-type": r.headers.get("content-type") || "" } }));
        }
        stat[kind]++;
      } catch (e) {
        if (aborted()) break;
        stat.failed++;
      }
      done++;
      if (performance.now() - lastReport > 250) {
        lastReport = performance.now();
        report(`Kacheln ${done.toLocaleString("de-DE")} / ${total.toLocaleString("de-DE")} · ${(stat.bytes / 1048576).toFixed(1)} MB`);
      }
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  if (aborted()) {
    commit();
    throw new DOMException("abgebrochen", "AbortError");
  }

  // 3) Cesium World Terrain: feinste Kacheln entlang der Routen anfordern (landen im Kachelspeicher)
  if (opts.sampleIon) {
    report("Cesium World Terrain entlang der Routen …");
    try {
      const pts = routes.flatMap((r) => thin(r, 120));
      await opts.sampleIon(pts);
    } catch (e) {
      console.warn("ion-Gelände", e);
    }
  }
  entry.complete = true;
  commit();
  return entry;
}

/** Belegter Speicher (MB) laut Browser, falls verfügbar */
export async function storageInfo() {
  try {
    const e = await navigator.storage.estimate();
    return { usedMB: e.usage / 1048576, quotaMB: e.quota / 1048576 };
  } catch {
    return null;
  }
}
