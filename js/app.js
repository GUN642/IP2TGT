// IP2TGT – Hauptanwendung: UI, Szenen-Setup, Kameras, Simulationsschleife.

import * as geo from "./geo.js?v=45";
import { TerrariumTerrainProvider, sampleTerrarium } from "./terrain.js?v=45";
import { getHelicopterDef } from "./models.js?v=45";
import { buildTrajectory, makePath, turnRadius, smoothGroundProfile, levelProfile } from "./flight.js?v=45";
import { VisualMode } from "./nvg.js?v=45";
import { Hud } from "./hud.js?v=45";
import { mountCockpit, moveCockpit } from "./cockpit.js?v=45";
import { createCapture } from "./capture.js?v=45";
import { ProfileView, paintProfile, PROFILE_LEGEND, SIGHT_COLORS } from "./profileview.js?v=45";
import { lzVisibility } from "./los.js?v=45";
import { analyzeLz, assessLz, drawRose, HELI_LEN } from "./lzcheck.js?v=45";
import { listMissions, saveMission, deleteMission, exportText, importText, sanitize } from "./missions.js?v=45";
import { initTutorial } from "./tutorial.js?v=45";
import { initChangelog, APP_VERSION } from "./changelog.js?v=45";
import { loadOsmBuildings, obstacleHeights, overpassQuery, buildingQuery } from "./buildings.js?v=45";
import { findArea, areaData, saveArea, listAreas, deleteArea, estimateTiles, storageInfo } from "./areacache.js?v=45";
import { loadObstacles, obstacleQuery } from "./obstacles.js?v=45";
import { openMapPicker, getCurrentPosition } from "./mappicker.js?v=45";
import { renderPlate, drawAerial } from "./plate.js?v=45";
import { googleTile, googleImageryProvider, setImageryKeys, setWms, wmsTile, wmsImageryProvider, wmsConfigured, wmsProbe, DEFAULT_WMS } from "./imagery.js?v=45";
import { sunMoon, events as astroEvents, assess, LIGHT_LABEL, relText } from "./astro.js?v=45";
import { SkyFx } from "./skyfx.js?v=45";

const Cesium = window.Cesium;
const { NM, FT, KT } = geo;
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

// ---------------------------------------------------------------------------
// Persistenz
// ---------------------------------------------------------------------------

const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("ip2tgt." + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("ip2tgt." + k, JSON.stringify(v));
    } catch {
      /* privat / blockiert */
    }
  },
};

// Mobilgeräte: weniger GPU-Last (kein MSAA, kleinerer Kachel-Cache)
const isMobile =
  window.matchMedia?.("(pointer: coarse)").matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

const DEFAULTS = {
  tgt: "32U NB 20005 62607",
  ip: "32U NB 12937 56630",
  approachMode: "ip",
  course: 90,
  courseRef: "mag",
  dist: 5,
  distUnit: "nm",
  agl: 100,
  gs: 80,
  decel: 0.5,
  leadIn: 0.5,
  hoverH: 10,
  hoverOnly: false,
  descRate: 2,
  obstacles: true,
  heli: "CH53",
  source: "ion",
  imagery: "auto",
  quality: isMobile ? "low" : "normal",
  buildings: true,
  shadows: true,
  routeShow: true,
  profileShow: true,
  plLz: "LZ",
  plCallsign: "",
  plSequence: "",
  plAlternate: "",
  plDiameter: 60,
  plDep: "",
  plRemarks: "",
  plMap: "aerial",
  plGoAround: "",
  plShow: null,
  missionName: "",
  ipSpacing: 3,
  profileMode: "terrain",
  trees: true,
  obstShow: true,
  forestHeight: 22,
  lzs: null,
  own: 0,
  cockpitFrame: false,
  labels: true,
  plLzIdx: 0,
  apDate: "",
  apTime: "",
  apTz: "local",
  apRef: "lz",
};
const cfg = Object.assign({}, DEFAULTS, store.get("cfg", {}));
// Landezonen: jede mit Muster, Callsign, Zeit am IP, Ground time (s) und Overshoot heading (früher: eine LZ)
const newLz = (o = {}) => ({ name: "", pos: "", heli: "CH53", cs: "", ipT: 0, seq: undefined, gap: "", ground: 60, dep: "", hover: false, hoverFt: 10, ...o });
if (!Array.isArray(cfg.lzs) || !cfg.lzs.length)
  cfg.lzs = [
    newLz({ name: cfg.plLz || "LZ", pos: cfg.tgt, heli: cfg.heli, cs: cfg.plCallsign || "", dep: cfg.plDep ?? "" }),
  ];
cfg.lzs = cfg.lzs.map((l) => newLz(l));
migrateOrder(cfg.lzs);
// v30 hatte eine gemeinsame Hover-Option für alle LZs -> auf jede LZ übertragen
if (cfg.hoverOnly) {
  for (const l of cfg.lzs) Object.assign(l, { hover: true, hoverFt: +cfg.hoverH || 10 });
  cfg.hoverOnly = false;
}
cfg.own = clampIdx(cfg.own);
function clampIdx(i) {
  return Math.min(Math.max(0, Math.round(+i || 0)), cfg.lzs.length - 1);
}
// Einmalige Umstellung bestehender Einstellungen auf Cesium ion (Token ist eingebaut)
if ((cfg.cfgVersion || 0) < 2) {
  cfg.source = "ion";
  cfg.cfgVersion = 2;
}
// Fest hinterlegter Cesium-ion-Token (öffentlich im Code sichtbar – im ion-Konto auf die
// GitHub-Pages-Adresse beschränken). Ein eigener Token im Schlüssel-Dialog hat Vorrang.
const DEFAULT_ION_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IktxNERkWWJCSElNMTQ1eVMiLCJqdGkiOiJiOGY1NWVkMi1lZjI4LTRhNzgtYjgzMy1hYTVmY2Q2MDQzMWIiLCJpZCI6NTMwMDM4LCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoidW5kZWZpbmVkX2RlZmF1bHQiLCJpYXQiOjE3OTI0MDE1NjN9.Vw5M193t72Yn1dDU4-MhxNWOgt-T33aMk8hyzvnYCAA";
const userIonToken = store.get("ionToken", "");
const keys = { ion: userIonToken || DEFAULT_ION_TOKEN, google: store.get("googleKey", "") };
setImageryKeys(keys);
// Eigener WMS-Luftbilddienst (Intranet): nur lokal gespeichert, nie im Missions-Link
setWms(store.get("wms", {}));
// v40: Intranet-WMS fest voreingestellt -> bisherige Einstellung „google“ einmalig auf „auto“
if (!cfg.imageryV) {
  cfg.imagery = "auto";
  cfg.imageryV = 1;
}
/** gewählte Luftbildquelle: "auto" (Intranet-WMS, wenn erreichbar, sonst Google), "wms" oder "google" */
const imageryMode = () => (["auto", "wms", "google"].includes(cfg.imagery) ? cfg.imagery : "auto");
/** tatsächlich zu verwendende Quelle ("wms" | "google"), bei „auto“ nach Erreichbarkeitsprüfung */
let autoSrc = ""; // Ergebnis der Erreichbarkeitsprüfung bei „auto“
async function imagerySource() {
  const m = imageryMode();
  if (m === "google" || !wmsConfigured()) return { src: "google" };
  const p = await wmsProbe();
  autoSrc = p.ok ? "wms" : "google";
  return p.ok ? { src: "wms" } : { src: "google", why: p.why || "keine Kachel", explicit: m === "wms" };
}

// Mission aus URL-Hash (teilbarer Link)
(function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const map = {
    tgt: "tgt",
    ip: "ip",
    crs: "course",
    dist: "dist",
    alt: "agl",
    gs: "gs",
    heli: "heli",
    mode: "approachMode",
    ref: "courseRef",
    unit: "distUnit",
    dec: "decel",
    lead: "leadIn",
    date: "apDate",
    time: "apTime",
    tz: "apTz",
    tref: "apRef",
  };
  let any = false;
  for (const [k, c] of Object.entries(map)) {
    if (k === "tgt") continue;
    if (h.has(k)) {
      const v = h.get(k);
      cfg[c] = typeof DEFAULTS[c] === "number" ? parseFloat(v) : v;
      any = true;
    }
  }
  if (any && !h.has("ip") && h.has("crs")) cfg.approachMode = "course";
  // Landezonen aus dem Link
  if (h.has("lzs")) {
    try {
      const list = JSON.parse(h.get("lzs"));
      if (Array.isArray(list) && list.length)
        cfg.lzs = list.map((l) =>
          newLz({ name: l.n, pos: l.p, heli: l.h, cs: l.c, ipT: +l.t || 0, seq: l.q, gap: l.s ?? "", ground: +l.g || 0, dep: l.d ?? "", hover: +l.v > 0, hoverFt: +l.v || 10 }),
        );
      if (h.has("sp")) cfg.ipSpacing = Math.max(0, parseFloat(h.get("sp")) || 0);
      migrateOrder(cfg.lzs);
      cfg.own = h.has("own") ? +h.get("own") : 0;
    } catch (e) {
      console.warn("Link: LZs", e);
    }
  } else if (h.has("tgt")) {
    cfg.lzs = [newLz({ ...cfg.lzs[0], pos: h.get("tgt"), heli: h.get("heli") || cfg.lzs[0].heli })];
    cfg.own = 0;
  }
  cfg.own = Math.min(Math.max(0, cfg.own | 0), cfg.lzs.length - 1);
  if (h.has("lzs") || h.has("tgt")) cfg.missionName = ""; // Planung aus dem Link, keine gespeicherte Mission
})();

const saveCfg = () => store.set("cfg", cfg);
// Anzeige-/Eingabeeinheit für Entfernungen (global umschaltbar)
const UNIT = () => (cfg.distUnit === "km" ? { f: 1000, lbl: "km" } : { f: NM, lbl: "NM" });

// ---------------------------------------------------------------------------
// Viewer
// ---------------------------------------------------------------------------

if (keys.ion) Cesium.Ion.defaultAccessToken = keys.ion;

const viewer = new Cesium.Viewer("cesium", {
  baseLayer: false,
  terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  animation: false,
  timeline: false,
  baseLayerPicker: false,
  geocoder: false,
  homeButton: false,
  sceneModePicker: false,
  navigationHelpButton: false,
  fullscreenButton: false,
  infoBox: false,
  selectionIndicator: false,
  scene3DOnly: true,
  msaaSamples: isMobile ? 1 : 4,
  shadows: false,
});
const scene = viewer.scene;
const globe = scene.globe;
const camera = scene.camera;
globe.depthTestAgainstTerrain = true;
globe.tileCacheSize = isMobile ? 250 : 600;
globe.preloadSiblings = !isMobile;
globe.baseColor = Cesium.Color.fromCssColorString("#1b2229");
scene.fog.enabled = true;
scene.highDynamicRange = false;
camera.frustum.near = 0.2;
scene.screenSpaceCameraController.minimumZoomDistance = 3;
viewer.shadowMap.softShadows = true;
viewer.shadowMap.size = 2048;
viewer.shadowMap.maximumDistance = 1200;
viewer.clock.shouldAnimate = false;

const visual = new VisualMode(viewer);
const skyfx = new SkyFx(viewer, visual);
// Liegt ein Bildpunkt (CSS-Pixel) hinter dem Cockpitrahmen (Dach, Streben, Instrumententafel)?
skyfx.frameOccludes = (x, y) => {
  if (sim.view !== "cockpit" || !document.body.classList.contains("frame-on")) return false;
  const svg = $("cockpit");
  svg.style.pointerEvents = "auto";
  try {
    return document.elementsFromPoint(x, y).some((e) => e !== svg && svg.contains(e));
  } finally {
    svg.style.pointerEvents = "";
  }
};
const hud = new Hud($("hud"));

// ---------------------------------------------------------------------------
// UI-Hilfen
// ---------------------------------------------------------------------------

let toastTimer;
function toast(msg, err = false, ms = 4200) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("err", err);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}
function loading(title, text) {
  if (title === false) {
    $("loading").hidden = true;
    return;
  }
  $("loading").hidden = false;
  if (title) $("loadTitle").textContent = title;
  $("loadText").textContent = text || "";
}
const segSet = {}; // id -> Setter (Anzeige nachziehen, z. B. nach dem Laden einer Mission)
function segInit(id, key, onChange) {
  const el = $(id);
  const set = (v) => {
    el.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  };
  segSet[id] = set;
  set(String(cfg[key] ?? ""));
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    set(b.dataset.v);
    if (key) {
      cfg[key] = b.dataset.v;
      saveCfg();
    }
    onChange && onChange(b.dataset.v);
  });
  return set;
}

// ---------------------------------------------------------------------------
// Geodaten-Quellen
// ---------------------------------------------------------------------------

const QUALITY = {
  low: { sse: 3, sse3d: 24, res: 0.85, msaa: 1 },
  normal: { sse: 1.8, sse3d: 12, res: 1, msaa: isMobile ? 1 : 4 },
  high: { sse: 1.2, sse3d: 6, res: Math.min(window.devicePixelRatio || 1, 2), msaa: isMobile ? 2 : 4 },
};
const data = { source: null, tileset: null, osm: null, osmFootprints: [], geoidN: 0 };

function applyQuality() {
  const q = QUALITY[cfg.quality] || QUALITY.normal;
  globe.maximumScreenSpaceError = q.sse;
  viewer.resolutionScale = q.res;
  scene.msaaSamples = q.msaa;
  if (data.tileset) data.tileset.maximumScreenSpaceError = q.sse3d;
}

// Luftbild des 3D-Globus: Google-Satellitenbilder (eigener Google-Key oder über Cesium ion)
// oder eigener WMS-Dienst (Intranet). Ist der WMS nicht erreichbar, wird Google verwendet.
let imagerySeq = 0;
async function addImagery() {
  const seq = ++imagerySeq;
  let wmsMsg = "";
  viewer.imageryLayers.removeAll();
  if (imageryMode() !== "google") {
    // Probe: eine Übersichtskachel über Deutschland (prüft Erreichbarkeit und CORS)
    const r = await imagerySource();
    let why = r.why || "";
    if (seq !== imagerySeq) return;
    syncImageryUi();
    if (r.src === "wms") {
      try {
        const prov = wmsImageryProvider();
        let errs = 0;
        prov.errorEvent.addEventListener(() => {
          if (++errs === 8) toast("Intranet-WMS: einzelne Luftbild-Kacheln konnten nicht geladen werden.", true, 6000);
        });
        viewer.imageryLayers.addImageryProvider(prov);
        return;
      } catch (e) {
        why = e?.message || String(e);
      }
    }
    // bei „auto“ (z. B. außerhalb des Intranets) still auf Google wechseln, nur bei expliziter Wahl melden
    if (imageryMode() === "wms") wmsMsg = `Intranet-WMS nicht erreichbar (${why || "keine Kachel"})`;
    console.warn(`Intranet-WMS nicht erreichbar (${why || "keine Kachel"}) – Google-Luftbild`);
  }
  try {
    const prov = await googleImageryProvider();
    if (seq !== imagerySeq) return;
    viewer.imageryLayers.addImageryProvider(prov);
    if (wmsMsg) toast(`${wmsMsg} – Google-Luftbild wird verwendet.`, true, 9000);
  } catch (e) {
    console.warn("Google-Luftbild", e);
    toast(
      `${wmsMsg ? wmsMsg + ". " : ""}Google-Luftbild nicht erreichbar (${e?.message || e}). Netzwerk/Cesium-ion-Token prüfen.`,
      true,
      9000,
    );
  }
}

async function setupData() {
  if (data.tileset) {
    scene.primitives.remove(data.tileset);
    data.tileset = null;
  }
  globe.show = true;
  const src = cfg.source;
  try {
    if (src === "google") {
      if (!keys.google && !keys.ion)
        throw new Error("Für Google 3D Tiles wird ein Google-API-Key oder ein Cesium-ion-Token benötigt.");
      viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider();
      await addImagery();
      data.tileset = await Cesium.createGooglePhotorealistic3DTileset(
        { key: keys.google || undefined, onlyUsingWithGoogleGeocoder: true },
        {
          maximumScreenSpaceError: QUALITY[cfg.quality].sse3d,
          shadows: Cesium.ShadowMode.RECEIVE_ONLY,
          // Tiefflug: Kamera bewegt sich ständig – Kacheln nicht zurückstellen oder verwerfen,
          // sonst bleiben grobe, graue Vorstufen im Bild stehen
          cullRequestsWhileMoving: false,
          foveatedScreenSpaceError: false,
          cacheBytes: (isMobile ? 768 : 2048) * 1048576,
          maximumCacheOverflowBytes: (isMobile ? 512 : 2048) * 1048576,
        },
      );
      scene.primitives.add(data.tileset);
      globe.show = false;
    } else if (src === "ion") {
      if (!keys.ion) throw new Error("Für Cesium ion wird ein Access Token benötigt.");
      viewer.terrainProvider = await Cesium.CesiumTerrainProvider.fromIonAssetId(1, { requestVertexNormals: true });
      await addImagery();
      if (cfg.buildings) {
        data.tileset = await Cesium.createOsmBuildingsAsync();
        scene.primitives.add(data.tileset);
      }
    } else {
      viewer.terrainProvider = new TerrariumTerrainProvider();
      await addImagery();
    }
    data.source = src;
  } catch (e) {
    console.error(e);
    toast(`${e.message || e} – Standard-Geodaten werden verwendet.`, true, 7000);
    // Auswahl bleibt erhalten; nur diese Sitzung nutzt die Standarddaten
    viewer.terrainProvider = new TerrariumTerrainProvider();
    await addImagery();
    data.source = "standard";
  }
  if (data.osm) data.osm.show = data.source === "standard" && cfg.buildings;
  applyQuality();
}

// ---------------------------------------------------------------------------
// Missionsberechnung
// ---------------------------------------------------------------------------

let mission = null;

const LZ_COLORS = ["#ff5c7a", "#5cc8ff", "#c38bff", "#ffd84d", "#7dff8a", "#ff9e5c", "#5cffe1", "#ff7de9"];
const lzColor = (i) => LZ_COLORS[i % LZ_COLORS.length];
const DEP_LEN = 3000; // dargestellte Abflugstrecke ab LZ (m)
const OBST_OVER = 10 * FT; // Überflughöhe über Bäumen/Hindernissen (m)
const IP_SPACING = 3; // s Standard-Abstand am IP zwischen aufeinanderfolgenden Luftfahrzeugen

// ---------------------------------------------------------------------------
// Anflugreihenfolge: lz.seq = Position am IP (0 = erstes Lfz), lz.gap = eigener Abstand zum
// Vorgänger in s ("" = Standardabstand cfg.ipSpacing). lz.ipT wird daraus berechnet.
// ---------------------------------------------------------------------------
const spacing = () => clamp(isFinite(+cfg.ipSpacing) ? +cfg.ipSpacing : IP_SPACING, 0, 600);
const gapOf = (l) => (l.gap === "" || l.gap == null || !isFinite(+l.gap) ? spacing() : clamp(+l.gap, 0, 600));
const seqOrder = () =>
  cfg.lzs.map((_, i) => i).sort((a, b) => (cfg.lzs[a].seq ?? Infinity) - (cfg.lzs[b].seq ?? Infinity) || a - b);
function normalizeOrder() {
  let t = 0;
  seqOrder().forEach((i, r) => {
    const l = cfg.lzs[i];
    l.seq = r;
    if (r > 0) t += gapOf(l);
    l.ipT = t;
  });
}
/** Ältere Daten (nur IP-Zeit je LZ): Reihenfolge und abweichende Abstände aus den Zeiten übernehmen */
function migrateOrder(lzs) {
  if (lzs.every((l) => Number.isFinite(+l.seq) && l.seq !== "" && l.seq != null)) return;
  const sp = isFinite(+cfg.ipSpacing) ? +cfg.ipSpacing : 3;
  const ord = lzs.map((_, i) => i).sort((a, b) => (+lzs[a].ipT || 0) - (+lzs[b].ipT || 0) || a - b);
  ord.forEach((i, r) => {
    lzs[i].seq = r;
    const d = r ? Math.round((+lzs[i].ipT || 0) - (+lzs[ord[r - 1]].ipT || 0)) : 0;
    lzs[i].gap = r && d !== sp ? d : "";
  });
}
const HELI_NAMES = { CH53: "CH-53", CH47: "CH-47F", H145: "H145M" };

function readNumber(id, def) {
  const v = parseFloat($(id).value);
  return isFinite(v) ? v : def;
}

/** "1:30" -> 90 s, "2" -> 120 s (Minuten), "" -> def */
function parseMinSec(str, def = 0) {
  const s = String(str ?? "").trim().replace(",", ".");
  if (!s) return def;
  const m = s.match(/^([+-]?)(\d*):(\d{1,2})$/);
  if (m) return (m[1] === "-" ? -1 : 1) * ((+m[2] || 0) * 60 + +m[3]);
  const v = parseFloat(s);
  return isFinite(v) ? v * 60 : def;
}
const fmtMinSec = (sec) => {
  const neg = sec < 0;
  sec = Math.round(Math.abs(sec));
  return `${neg ? "-" : ""}${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/**
 * Berechnet alle Anflüge (gemeinsamer IP, je LZ eigener Endanflug). Rückgabe: der eigene Anflug
 * (Felder wie bisher) mit .legs = alle gültigen Anflüge und .ownIdx.
 */
function computeMission() {
  const res = { ok: false, legs: [] };
  const cards = [...document.querySelectorAll(".lz-card")];
  let ref = null;
  const tgts = cfg.lzs.map((lz, i) => {
    const card = cards[i];
    const inp = card?.querySelector(".lz-pos");
    const meta = card?.querySelector(".lz-meta");
    const str = (lz.pos || "").trim();
    try {
      const c = geo.parseCoordinate(str, ref ? geo.toMgrs(ref.lat, ref.lon) : undefined);
      ref = ref || c;
      inp?.classList.remove("err");
      inp?.classList.add("ok");
      if (meta) meta.innerHTML = coordMeta(c);
      return c;
    } catch (e) {
      inp?.classList.toggle("err", !!str);
      inp?.classList.remove("ok");
      if (meta)
        meta.innerHTML = str ? `<span class="e">${e.message}</span>` : `<span>Koordinate eingeben oder auf der Karte wählen</span>`;
      card?.querySelector(".lz-sum")?.replaceChildren();
      return null;
    }
  });
  const ownTgt = tgts[cfg.own];
  if (!ownTgt) {
    $("summary").innerHTML = "";
    res.error = `Landezone ${cfg.own + 1} (eigene): ${cfg.lzs[cfg.own].pos ? "Koordinate prüfen" : "bitte eingeben"}.`;
    return res;
  }
  const leadIdx = tgts.findIndex(Boolean);
  const lead = tgts[leadIdx];
  let ip;
  if (cfg.approachMode === "ip") {
    const ipStr = $("ipInput").value.trim();
    try {
      ip = geo.parseCoordinate(ipStr, geo.toMgrs(lead.lat, lead.lon));
      $("ipInput").classList.remove("err");
      $("ipInput").classList.add("ok");
      $("ipMeta").innerHTML = coordMeta(ip);
    } catch (e) {
      $("ipInput").classList.toggle("err", !!ipStr);
      $("ipInput").classList.remove("ok");
      $("ipMeta").innerHTML = ipStr
        ? `<span class="e">${e.message}</span>`
        : `<span>Kein IP? → „Kurs &amp; Distanz“ wählen</span>`;
      $("summary").innerHTML = "";
      res.error = ipStr ? "IP: " + e.message : "Bitte IP eingeben oder Kurs & Distanz wählen.";
      return res;
    }
  } else {
    // IP aus Kurs und Entfernung zur ersten LZ
    const varL = geo.magneticDeclination(lead.lat, lead.lon);
    const c = readNumber("courseInput", 0);
    const crs = geo.norm360(cfg.courseRef === "mag" ? c + varL : c);
    const d = readNumber("distInput", 5) * (cfg.distUnit === "km" ? 1000 : NM);
    const p = geo.direct(lead.lat, lead.lon, crs + 180, d);
    ip = { lat: p.lat, lon: p.lon, type: "DERIVED" };
    $("ipDerived").innerHTML =
      `IP (berechnet, Kurs/Distanz zu LZ ${leadIdx + 1}): <b>${geo.toMgrs(ip.lat, ip.lon)}</b><br>${geo.formatDDM(ip.lat, ip.lon)}`;
  }

  const leadIn0 = Math.max(0, readNumber("leadIn", 0.5)) * UNIT().f;
  const gs = readNumber("gsNum", 80) * KT;
  const decelIn = readNumber("decel", 0.5) * UNIT().f;
  const agl = readNumber("aglNum", 100) * FT;
  const descRate = readNumber("descRate", 2) * FT;
  // Einflug zum IP: alle auf dem Kurs der ersten LZ (gemeinsamer Anflugweg bis zum IP)
  const ingress = geo.inverse(ip.lat, ip.lon, lead.lat, lead.lon).course1;
  const ipTs = cfg.lzs.map((lz) => +lz.ipT || 0);
  const t0 = Math.min(...ipTs.filter((_, i) => tgts[i]));
  const ds = 50;

  for (let i = 0; i < cfg.lzs.length; i++) {
    const tgt = tgts[i];
    if (!tgt) continue;
    const lz = cfg.lzs[i];
    const card = cards[i];
    const inv = geo.inverse(ip.lat, ip.lon, tgt.lat, tgt.lon);
    const dist = inv.distance;
    const variation = geo.magneticDeclination(tgt.lat, tgt.lon);
    const sum = card?.querySelector(".lz-sum");
    let err = "";
    if (dist < 300) err = "IP und LZ liegen zu nah beieinander (< 300 m).";
    else if (dist > 150000) err = "Entfernung IP–LZ > 80 NM – bitte prüfen.";
    if (err) {
      if (sum) sum.innerHTML = `<span class="e">${err}</span>`;
      if (i === cfg.own) {
        res.error = err;
        $("summary").innerHTML = `<span class="chip" style="color:var(--danger)">${err}</span>`;
        return res;
      }
      continue;
    }
    const courseTrue = inv.course1;
    const courseMag = geo.norm360(courseTrue - variation);
    const ipT = ipTs[i];
    const leadIn = leadIn0 + (ipT - t0) * gs;
    const start = leadIn > 1 ? geo.direct(ip.lat, ip.lon, ingress + 180, leadIn) : { lat: ip.lat, lon: ip.lon };
    const vstart = leadIn > 1 ? geo.direct(ip.lat, ip.lon, courseTrue + 180, leadIn) : { lat: ip.lat, lon: ip.lon };
    const inv2 = geo.inverse(vstart.lat, vstart.lon, tgt.lat, tgt.lon);
    const decel = Math.min(decelIn, dist * 0.9);
    const ete = (dist - decel) / gs + (2 * decel) / gs;
    const depIn = parseFloat(lz.dep);
    const depMag = isFinite(depIn) ? geo.norm360(depIn) : courseMag;
    const depTrue = geo.norm360(depMag + variation);
    const ground = Math.max(0, +lz.ground || 0);
    // Landung: Anflug endet in 10 ft, dann senkrecht aufsetzen. Hover (je LZ): Anflug endet in der
    // eingestellten Hover-Höhe, dort bleibt das Luftfahrzeug für die Ground time.
    const hoverStay = lz.hover ? clamp(+lz.hoverFt || 10, 1, 300) * FT : 0;
    const hoverH = lz.hover ? hoverStay : 10 * FT;
    const tLz = ipT - t0 + ete + 3 + Math.max(3, (Math.abs(hoverH - hoverStay) / descRate) * 1.4);
    const depEnd = geo.direct(tgt.lat, tgt.lon, depTrue, DEP_LEN);
    const leg = {
      ok: true,
      i,
      tgt,
      ip,
      start: vstart,
      pathStart: start,
      ingress,
      courseTrue,
      courseMag,
      variation,
      dist,
      leadIn,
      courseStart: inv2.course1,
      length: inv2.distance,
      gs,
      decel,
      agl,
      hoverH,
      hoverStay,
      descRate,
      ete,
      ipT: ipT - t0,
      seq: +lz.seq || 0,
      ground,
      depMag,
      depTrue,
      depEnd,
      heli: lz.heli,
      cs: (lz.cs || "").trim(),
      name: (lz.name || "").trim() || `LZ ${i + 1}`,
      color: lzColor(i),
      tLz,
      path: makePath([start, ip, tgt], ds, turnRadius(gs)),
    };
    res.legs.push(leg);
    if (sum)
      sum.innerHTML =
        `<b>${geo.fmtCourse(courseMag)}°M</b> · ${(dist / UNIT().f).toFixed(2)} ${UNIT().lbl} · ETE ${geo.fmtTime(ete)}` +
        `<br>IP +${fmtMinSec(ipT - t0)} → LZ +${fmtMinSec(tLz)} → DEP +${fmtMinSec(tLz + ground)} · ${hoverStay ? `Hover ${Math.round(hoverStay / FT)} ft` : "Landung"} ${Math.round(ground)} s · OS HDG ${geo.fmtCourse(depMag)}°M`;
  }
  const own = res.legs.find((l) => l.i === cfg.own);
  Object.assign(res, own, { ok: true, legs: res.legs, ownIdx: cfg.own });

  $("summary").innerHTML = [
    `<span class="chip"><label>KURS</label>${geo.fmtCourse(own.courseMag)}°M · ${geo.fmtCourse(own.courseTrue)}°T</span>`,
    cfg.distUnit === "km"
      ? `<span class="chip"><label>DIST</label>${(own.dist / 1000).toFixed(2)} km · ${(own.dist / NM).toFixed(2)} NM</span>`
      : `<span class="chip"><label>DIST</label>${(own.dist / NM).toFixed(2)} NM · ${(own.dist / 1000).toFixed(2)} km</span>`,
    `<span class="chip"><label>ETE</label>${geo.fmtTime(own.ete)}</span>`,
    `<span class="chip"><label>VAR</label>${Math.abs(own.variation).toFixed(1)}°${own.variation >= 0 ? "E" : "W"}</span>`,
    `<span class="chip" id="elevChip"><label>LZ ELEV</label>…</span>`,
    res.legs.length > 1 ? `<span class="chip"><label>EIGENE</label>${escapeHtml(own.cs || own.name)}</span>` : "",
  ].join("");
  updateElevation(own.tgt);
  refreshPlateLzSelect(res.legs);

  // Anflugzeit: eingegebene Uhrzeit gilt für den eigenen IP-Überflug bzw. die eigene Landung;
  // daraus die Uhrzeiten aller LZs (vor dem Start ohne Trajektorie geschätzt)
  const refDate = approachRefDate();
  const base = refDate.getTime() - (cfg.apRef === "lz" ? own.tLz : own.ipT) * 1000;
  for (const l of res.legs) {
    l.timeIP = new Date(base + l.ipT * 1000);
    l.timeLZ = new Date(base + l.tLz * 1000);
  }
  res.timeIP = own.timeIP;
  res.timeLZ = own.timeLZ;
  renderAstro(res);
  if (!sim.traj) {
    skyfx.setLocation(own.tgt);
    skyfx.setTime(own.timeIP);
  }
  return res;
}

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------------------------------------------------------------------------
// Anflugzeit, Sonne & Mond
// ---------------------------------------------------------------------------

const pad2 = (n) => String(n).padStart(2, "0");
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Eingegebene Uhrzeit (gilt für IP-Überflug oder Landung) als Date */
function approachRefDate() {
  const date = $("apDate").value || todayStr();
  const time = $("apTime").value || "10:30";
  const d = new Date(`${date}T${time}:00${cfg.apTz === "utc" ? "Z" : ""}`);
  return isNaN(d) ? new Date() : d;
}
/** Uhrzeit in der gewählten Zeitzone: "21:35L" bzw. "20:35Z" */
function fmtClock(d, tz = cfg.apTz, sec = false) {
  const u = tz === "utc";
  const h = u ? d.getUTCHours() : d.getHours();
  const m = u ? d.getUTCMinutes() : d.getMinutes();
  const s = u ? d.getUTCSeconds() : d.getSeconds();
  return `${pad2(h)}:${pad2(m)}${sec ? ":" + pad2(s) : ""}${u ? "Z" : "L"}`;
}
const fmtAz = (az) => String(Math.round(((az % 360) + 360) % 360) % 360).padStart(3, "0");

/** kleines Mondphasen-Symbol (SVG-Pfad), beleuchteter Rand rechts bei zunehmendem Mond */
function moonIcon(cx, cy, r, k, waxing, cls = "") {
  const rx = Math.abs(2 * k - 1) * r;
  const s1 = waxing ? 1 : 0;
  const s2 = waxing ? (k < 0.5 ? 0 : 1) : k < 0.5 ? 1 : 0;
  const lit =
    k > 0.985
      ? `<circle cx="${cx}" cy="${cy}" r="${r}" class="moon-lit"/>`
      : k < 0.015
        ? ""
        : `<path class="moon-lit" d="M${cx} ${cy - r}A${r} ${r} 0 0 ${s1} ${cx} ${cy + r}A${rx.toFixed(2)} ${r} 0 0 ${s2} ${cx} ${cy - r}Z"/>`;
  return `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="${r}" class="moon-dark"/>${lit}</g>`;
}
function sunIcon(cx, cy, r, cls = "") {
  let rays = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    rays += `M${(cx + Math.cos(a) * r * 1.35).toFixed(1)} ${(cy + Math.sin(a) * r * 1.35).toFixed(1)}L${(cx + Math.cos(a) * r * 1.9).toFixed(1)} ${(cy + Math.sin(a) * r * 1.9).toFixed(1)}`;
  }
  return `<g class="sun-ic ${cls}"><circle cx="${cx}" cy="${cy}" r="${r}"/><path d="${rays}"/></g>`;
}

/** Himmelsdiagramm, Anflugkurs oben: Mitte = Zenit, Rand = Horizont */
function skyPlot(a, courseTrue, courseMag) {
  const S = 176,
    c = S / 2,
    R = 72;
  const pt = (rel, alt) => {
    const r = alt >= 0 ? R * (1 - alt / 90) : R + 7;
    return [c + r * Math.sin(rel * DEG), c - r * Math.cos(rel * DEG)];
  };
  const sector = (a0, a1, alt0, alt1) => {
    const r0 = R * (1 - alt1 / 90),
      r1 = R * (1 - alt0 / 90);
    const p = (r, an) => `${(c + r * Math.sin(an * DEG)).toFixed(1)} ${(c - r * Math.cos(an * DEG)).toFixed(1)}`;
    return `M${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
  };
  let svg = `<svg viewBox="0 0 ${S} ${S}" class="skyplot" role="img" aria-label="Sonne und Mond relativ zum Anflugkurs">`;
  svg += `<circle cx="${c}" cy="${c}" r="${R}" class="hz"/>`;
  svg += `<circle cx="${c}" cy="${c}" r="${R * (2 / 3)}" class="ring"/><circle cx="${c}" cy="${c}" r="${R / 3}" class="ring"/>`;
  svg += `<path d="${sector(-30, 30, 0, 25)}" class="zone-glare"/>`;
  svg += `<path d="${sector(-20, 20, 0, 20)}" class="zone-nvg"/>`;
  for (const [deg, l] of [
    [90, "R"],
    [180, ""],
    [270, "L"],
  ]) {
    const [x, y] = pt(deg, -9);
    if (l) svg += `<text x="${x}" y="${y + 3}" class="lbl">${l}</text>`;
  }
  svg += `<path d="M${c} ${c + 9}L${c} ${c - R + 4}" class="crs"/><path d="M${c - 5} ${c - R + 12}L${c} ${c - R + 3}L${c + 5} ${c - R + 12}" class="crs"/>`;
  svg += `<text x="${c}" y="9" class="crs-t">${geo.fmtCourse(courseMag)}°M</text>`;
  svg += `<text x="${c + R * 0.5 + 3}" y="${c - R * 0.88}" class="zl">Blendzone</text>`;
  // Gestirne
  const sRel = a.sun.az - courseTrue;
  const mRel = a.moon.az - courseTrue;
  const [mx, my] = pt(mRel, a.moon.alt);
  const [sx, sy] = pt(sRel, a.sun.alt);
  svg += moonIcon(mx, my, 6.5, a.moon.illum, a.moon.waxing, a.moon.alt < 0 ? "below" : "");
  svg += sunIcon(sx, sy, 5, a.sun.alt < 0 ? "below" : "");
  svg += `</svg>`;
  return svg;
}

/** Kurzzeilen für die Approach Plate; "!" am Anfang = Warnzeile */
function plateAstro(m) {
  const a = sunMoon(m.timeLZ, m.tgt.lat, m.tgt.lon);
  const v = m.variation;
  const otherTz = cfg.apTz === "utc" ? "local" : "utc";
  const light = { DAY: "DAY", CIVIL: "CIVIL TWILIGHT", NAUTICAL: "NAUT. TWILIGHT", HLL: "NIGHT · HLL", LLL: "NIGHT · LLL" }[a.light];
  const lines = [
    `L-TIME ${fmtClock(m.timeLZ)} (${fmtClock(m.timeLZ, otherTz)}) · ${cfg.apTz === "utc" ? m.timeLZ.toISOString().slice(0, 10) : `${m.timeLZ.getFullYear()}-${pad2(m.timeLZ.getMonth() + 1)}-${pad2(m.timeLZ.getDate())}`}`,
    `SUN  ${fmtAz(a.sun.az - v)}°M  ${a.sun.alt >= 0 ? "+" : ""}${Math.round(a.sun.alt)}°`,
    `MOON ${fmtAz(a.moon.az - v)}°M  ${a.moon.alt >= 0 ? "+" : ""}${Math.round(a.moon.alt)}° · ${Math.round(a.moon.illum * 100)} % · ${a.moon.diamArcmin.toFixed(1)}′`,
    `${light} · ${a.lux >= 10 ? Math.round(a.lux) : a.lux.toExponential(1)} lx`,
  ];
  const top = assess(a, m.courseTrue).find((x) => x.level === "danger");
  if (top) lines.push(top.icon === "☀" ? "!SUN AHEAD – GLARE ON FINAL" : "!MOON AHEAD – NVG GAIN DROPS");
  return lines;
}

let astroSeq = 0;
function renderAstro(m) {
  const el = $("astroInfo");
  if (!m || !m.tgt) return (el.innerHTML = "");
  const seq = ++astroSeq;
  const mid = new Date((m.timeIP.getTime() + m.timeLZ.getTime()) / 2);
  const aIP = sunMoon(m.timeIP, m.tgt.lat, m.tgt.lon);
  const a = sunMoon(m.timeLZ, m.tgt.lat, m.tgt.lon);
  const am = sunMoon(mid, m.tgt.lat, m.tgt.lon);
  const ev = astroEvents(new Date(mid.getTime() - 12 * 3600e3), new Date(mid.getTime() + 12 * 3600e3), m.tgt.lat, m.tgt.lon);
  if (seq !== astroSeq) return;
  const v = m.variation;
  const otherTz = cfg.apTz === "utc" ? "local" : "utc";
  const rel = (az) => relText(az - m.courseTrue);
  const deg = (x) => `${x >= 0 ? "" : "−"}${Math.abs(x).toFixed(1)}°`;
  const items = assess(am, m.courseTrue);
  const lightCls = { DAY: "day", CIVIL: "tw", NAUTICAL: "tw", HLL: "hll", LLL: "lll" }[am.light];
  const luxTxt = am.lux >= 10 ? `${Math.round(am.lux).toLocaleString("de-DE")} lx` : `${am.lux.toExponential(1).replace(".", ",")} lx`;
  const evTxt = ev
    .filter((e) => e.code !== "BMCT" && e.code !== "EECT")
    .map((e) => `<span class="ev ${e.body}" title="${e.label}"><b>${e.code}</b> ${fmtClock(e.t)}</span>`)
    .join("");
  const moonBelow = a.moon.alt < -0.5;
  el.innerHTML = `
    <div class="astro-time">
      <span><label>IP</label>${fmtClock(m.timeIP)} <i>${fmtClock(m.timeIP, otherTz)}</i></span>
      <span><label>LZ</label>${fmtClock(m.timeLZ)} <i>${fmtClock(m.timeLZ, otherTz)}</i></span>
      <span class="light ${lightCls}" title="Beleuchtungsstärke am Boden (Richtwert, klarer Himmel). HLL/LLL-Grenze 0,0022 lx">${LIGHT_LABEL[am.light]} · ${luxTxt}</span>
    </div>
    <div class="astro-main">
      ${skyPlot(am, m.courseTrue, m.courseMag)}
      <div class="astro-cards">
        <div class="acard sun ${a.sun.alt < -0.833 ? "down" : ""}">
          <h3>${sunIcon(8, 8, 3.6)} Sonne</h3>
          <dl>
            <dt>Azimut</dt><dd>${fmtAz(a.sun.az)}°T · ${fmtAz(a.sun.az - v)}°M</dd>
            <dt>Höhe</dt><dd>${deg(a.sun.alt)}${a.sun.alt < -0.833 ? " (unter Horizont)" : ""}</dd>
            <dt>Richtung</dt><dd>${rel(a.sun.az)}</dd>
          </dl>
        </div>
        <div class="acard moon ${moonBelow ? "down" : ""}">
          <h3><svg viewBox="0 0 16 16" width="16" height="16">${moonIcon(8, 8, 6.5, a.moon.illum, a.moon.waxing)}</svg> Mond</h3>
          <dl>
            <dt>Azimut</dt><dd>${fmtAz(a.moon.az)}°T · ${fmtAz(a.moon.az - v)}°M</dd>
            <dt>Höhe</dt><dd>${deg(a.moon.alt)}${moonBelow ? " (unter Horizont)" : ""}</dd>
            <dt>Richtung</dt><dd>${rel(a.moon.az)}</dd>
            <dt>Beleuchtet</dt><dd><b>${Math.round(a.moon.illum * 100)} %</b> · ${a.moon.phase}</dd>
            <dt>Größe</dt><dd>${a.moon.diamArcmin.toFixed(1)}′ · ${Math.round(a.moon.sizePct)} %</dd>
            <dt>Helligkeit</dt><dd>${a.moon.mag.toFixed(1)} mag · ${Math.round(Math.pow(10, -0.4 * (a.moon.mag + 12.73)) * 100)} % Vollmond</dd>
          </dl>
        </div>
      </div>
    </div>
    ${Math.abs(aIP.sun.alt - a.sun.alt) > 1 || Math.abs(aIP.moon.alt - a.moon.alt) > 1 ? `<div class="muted small">Am IP: Sonne ${deg(aIP.sun.alt)}, Mond ${deg(aIP.moon.alt)}</div>` : ""}
    <ul class="impact">${items.map((it) => `<li class="${it.level}"><span>${it.icon}</span>${it.text}</li>`).join("")}</ul>
    <div class="events">${evTxt || '<span class="muted">keine Auf-/Untergänge ±12 h</span>'}</div>`;
}

let elevSeq = 0;
async function updateElevation(tgt) {
  const seq = ++elevSeq;
  try {
    const [h] = await sampleTerrarium([tgt], 14);
    if (seq !== elevSeq) return;
    const el = $("elevChip");
    if (el) {
      el.innerHTML = `<label>LZ ELEV</label>${Math.round(h / FT)} ft`;
      if (cfg.profileMode === "level")
        el.insertAdjacentHTML(
          "afterend",
          `<span class="chip"><label>ANFLUG</label>${Math.round(h / FT + readNumber("aglNum", 100))} ft MSL konstant</span>`,
        );
    }
  } catch {
    const el = $("elevChip");
    if (el) el.innerHTML = `<label>LZ ELEV</label>—`;
  }
}

function coordMeta(c) {
  const mg = geo.toMgrs(c.lat, c.lon);
  if (c.type === "MGRS") return `<b>${mg}</b> · ${geo.formatDDM(c.lat, c.lon)}`;
  return `<b>${geo.formatDDM(c.lat, c.lon)}</b> · ${mg}`;
}

// ---------------------------------------------------------------------------
// Landezonen-Karten im Panel
// ---------------------------------------------------------------------------

const ICON_MAP = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>`;
const ICON_GPS = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`;

function renderLzCards() {
  const n = cfg.lzs.length;
  $("lzList").innerHTML = cfg.lzs
    .map(
      (lz, i) => `
    <div class="lz-card${i === cfg.own ? " own" : ""}" data-i="${i}" style="--lzc:${lzColor(i)}">
      <div class="lz-head">
        <span class="lz-badge">${i + 1}</span>
        <input class="lz-name" type="text" spellcheck="false" placeholder="LZ-Name (z. B. LZ EAGLE)" value="${escapeHtml(lz.name)}" />
        <button type="button" class="icon-btn lz-own${i === cfg.own ? " on" : ""}" title="Eigenes Luftfahrzeug: Cockpit, HUD und Telemetrie">${i === cfg.own ? "★ Eigene" : "☆"}</button>
        ${n > 1 ? `<button type="button" class="icon-btn lz-del" title="LZ entfernen" aria-label="LZ ${i + 1} entfernen">✕</button>` : ""}
      </div>
      <div class="coord-input">
        <input class="lz-pos" type="text" spellcheck="false" autocomplete="off" value="${escapeHtml(lz.pos)}"
          placeholder="MGRS oder Lat/Lon, z. B. 32U NB 20005 62607" />
        <button type="button" class="icon-btn lz-pick" title="Auf Karte wählen">${ICON_MAP}</button>
        <button type="button" class="icon-btn lz-gps" title="Aktuelle Position übernehmen (GPS)">${ICON_GPS}</button>
      </div>
      <div class="coord-meta lz-meta"></div>
      <div class="lz-grid">
        <label class="field w3"><span>Muster</span><select class="lz-heli">
          ${Object.entries(HELI_NAMES)
            .map(([k, v]) => `<option value="${k}"${lz.heli === k ? " selected" : ""}>${v}</option>`)
            .join("")}
        </select></label>
        <label class="field w3"><span>Callsign</span><input class="lz-cs" type="text" spellcheck="false" placeholder="z. B. HAWK 1${i + 1}" value="${escapeHtml(lz.cs)}" /></label>
        <div class="field w2"><span title="Position in der Anflugreihenfolge und Zeit am IP (Reihenfolge unten unter „Anflugreihenfolge“ ändern)">Anflug · IP</span><output class="lz-seqout">${n > 1 ? `${lz.seq + 1}. · +${fmtMinSec(lz.ipT)}` : "1. · +0:00"}</output></div>
        <label class="field w2"><span title="Zeit in der LZ (am Boden bzw. im Hover) in Sekunden">Ground time (s)</span><input class="lz-gnd" type="number" min="0" max="3600" step="1" inputmode="numeric" placeholder="0" value="${Math.round(+lz.ground || 0)}" /></label>
        <label class="field w2 lz-depf"><span title="Abflugkurs nach der Ground time (leer = wie Anflug)">Overshoot heading °M</span><input class="lz-dep" type="number" min="0" max="360" step="1" placeholder="= Anflug" value="${escapeHtml(lz.dep)}" /></label>
        <div class="lz-hov">
          <label class="check"><input class="lz-hovon" type="checkbox"${lz.hover ? " checked" : ""} /> Im Hover bleiben (nicht landen)</label>
          <label class="lz-hovh" title="Anflug endet in dieser Höhe; dort Hover für die Ground time"${lz.hover ? "" : " hidden"}><input class="lz-hovft" type="number" min="1" max="300" step="1" inputmode="numeric" value="${Math.round(+lz.hoverFt || 10)}" /> ft</label>
        </div>
      </div>
      <div class="lz-sum"></div>
      <button type="button" class="link-btn lz-check" title="Hangneigung, Platz für das Muster, Hindernisse, freie Sektoren und Sicht auf die LZ">🔍 LZ prüfen</button>
    </div>`,
    )
    .join("");
  $("lzCount").textContent = n > 1 ? `${n} LZs` : "";
  renderSeq();
}

/** Anflugreihenfolge (ab 2 LZs): Liste zum Umsortieren (Ziehen oder ▲▼) + Abstände */
function renderSeq() {
  const box = $("seqBox");
  const n = cfg.lzs.length;
  box.hidden = n < 2;
  if (n < 2) return;
  const sp = spacing();
  if (document.activeElement !== $("ipSpacing")) $("ipSpacing").value = sp;
  $("seqList").innerHTML = seqOrder()
    .map((i, r) => {
      const l = cfg.lzs[i];
      const who = escapeHtml((l.cs || "").trim() || (l.name || "").trim() || `LZ ${i + 1}`);
      const sub = (l.cs || "").trim() && (l.name || "").trim() ? escapeHtml(l.name.trim()) : "";
      return `<li data-i="${i}" style="--lzc:${lzColor(i)}">
        <span class="seq-grip" title="Ziehen zum Verschieben" aria-hidden="true">⠿</span>
        <span class="seq-n">${r + 1}.</span>
        <span class="seq-who" title="LZ ${i + 1}${sub ? " · " + sub : ""}"><b>${who}</b>${sub ? `<i>${sub}</i>` : ""}</span>
        ${
          r
            ? `<label class="seq-gap" title="Abstand zum Vorgänger am IP (leer = Standard ${sp} s)">+<input type="number" min="0" max="600" step="1" inputmode="numeric" placeholder="${sp}" value="${l.gap === "" || l.gap == null ? "" : +l.gap}" />s</label>`
            : `<span class="seq-gap first">—</span>`
        }
        <span class="seq-t" title="Zeit am IP">+${fmtMinSec(l.ipT)}</span>
        <span class="seq-mv">
          <button type="button" class="icon-btn seq-up" title="Früher anfliegen" aria-label="${who} nach vorne"${r ? "" : " disabled"}>▲</button>
          <button type="button" class="icon-btn seq-dn" title="Später anfliegen" aria-label="${who} nach hinten"${r < n - 1 ? "" : " disabled"}>▼</button>
        </span>
      </li>`;
    })
    .join("");
}

function bindSeq() {
  const list = $("seqList");
  const applyDom = () => {
    [...list.children].forEach((li, r) => (cfg.lzs[+li.dataset.i].seq = r));
    refreshLzCards();
  };
  // Zeiten in Liste/Karten aktualisieren, ohne das Eingabefeld neu aufzubauen
  const retime = () => {
    normalizeOrder();
    for (const li of list.children) li.querySelector(".seq-t").textContent = `+${fmtMinSec(cfg.lzs[+li.dataset.i].ipT)}`;
    document.querySelectorAll(".lz-card").forEach((c, i) => {
      const o = c.querySelector(".lz-seqout");
      if (o) o.textContent = `${cfg.lzs[i].seq + 1}. · +${fmtMinSec(cfg.lzs[i].ipT)}`;
    });
    for (const inp of list.querySelectorAll(".seq-gap input")) inp.placeholder = spacing();
    saveCfg();
    onMissionInput();
  };
  $("ipSpacing").addEventListener("input", (e) => {
    const v = parseFloat(e.target.value);
    cfg.ipSpacing = isFinite(v) ? clamp(v, 0, 600) : IP_SPACING;
    retime();
  });
  $("ipSpacing").addEventListener("change", () => renderSeq());
  list.addEventListener("input", (e) => {
    const inp = e.target.closest(".seq-gap input");
    if (!inp) return;
    const v = parseFloat(inp.value);
    cfg.lzs[+inp.closest("li").dataset.i].gap = isFinite(v) ? clamp(v, 0, 600) : "";
    retime();
  });
  list.addEventListener("click", (e) => {
    const b = e.target.closest(".seq-up, .seq-dn");
    if (!b) return;
    const li = b.closest("li");
    if (b.classList.contains("seq-up") && li.previousElementSibling) list.insertBefore(li, li.previousElementSibling);
    else if (b.classList.contains("seq-dn") && li.nextElementSibling) list.insertBefore(li.nextElementSibling, li);
    const i = li.dataset.i;
    applyDom();
    list.querySelector(`li[data-i="${i}"] .${b.classList.contains("seq-up") ? "seq-up" : "seq-dn"}:not(:disabled)`)?.focus();
  });
  // Ziehen am Griff (Maus und Touch)
  list.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(".seq-grip");
    if (!grip) return;
    e.preventDefault();
    const li = grip.closest("li");
    const start = [...list.children].map((x) => x.dataset.i).join();
    li.classList.add("dragging");
    try {
      grip.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev) => {
      for (const x of list.children) {
        if (x === li) continue;
        const r = x.getBoundingClientRect();
        if (ev.clientY < r.top || ev.clientY >= r.bottom) continue;
        const before = ev.clientY < r.top + r.height / 2;
        list.insertBefore(li, before ? x : x.nextSibling);
        break;
      }
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      li.classList.remove("dragging");
      if ([...list.children].map((x) => x.dataset.i).join() !== start) applyDom();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  });
}

function bindLzCards() {
  const list = $("lzList");
  const idxOf = (el) => +el.closest(".lz-card").dataset.i;
  list.addEventListener("input", (e) => {
    const t = e.target;
    const card = t.closest(".lz-card");
    if (!card) return;
    const lz = cfg.lzs[idxOf(t)];
    if (t.classList.contains("lz-name")) lz.name = t.value;
    else if (t.classList.contains("lz-pos")) lz.pos = t.value;
    else if (t.classList.contains("lz-cs")) lz.cs = t.value;
    else if (t.classList.contains("lz-heli")) lz.heli = t.value;
    else if (t.classList.contains("lz-gnd")) lz.ground = Math.max(0, Math.round(parseFloat(t.value) || 0));
    else if (t.classList.contains("lz-dep")) lz.dep = t.value;
    else if (t.classList.contains("lz-hovon")) {
      lz.hover = t.checked;
      card.querySelector(".lz-hovh").hidden = !t.checked;
    } else if (t.classList.contains("lz-hovft")) lz.hoverFt = Math.max(1, Math.round(parseFloat(t.value) || 10));
    if (t.classList.contains("lz-heli") && idxOf(t) === cfg.own) cfg.heli = t.value;
    if (t.classList.contains("lz-name") || t.classList.contains("lz-cs")) renderSeq();
    onMissionInput();
  });
  list.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const i = idxOf(b);
    if (b.classList.contains("lz-own")) {
      cfg.own = i;
      cfg.heli = cfg.lzs[i].heli;
      refreshLzCards();
    } else if (b.classList.contains("lz-del")) {
      const lz = cfg.lzs[i];
      if ((lz.pos || lz.cs) && !confirm(`${lz.name || "LZ " + (i + 1)} entfernen?`)) return;
      cfg.lzs.splice(i, 1);
      if (cfg.lzs.length === 1) cfg.lzs[0].gap = "";
      if (cfg.own >= i && cfg.own > 0) cfg.own--;
      cfg.own = clampIdx(cfg.own);
      refreshLzCards();
    } else if (b.classList.contains("lz-pick")) pickOnMap("tgt", false, i);
    else if (b.classList.contains("lz-gps")) useGpsFor("tgt", b, i);
    else if (b.classList.contains("lz-check")) openLzCheck(i);
  });
  $("lzAdd").addEventListener("click", () => {
    const prev = cfg.lzs[cfg.lzs.length - 1];
    // Callsign hochzählen (HAWK 11 -> HAWK 12), hinten in der Anflugreihenfolge, Muster wie zuvor
    const cs = (prev.cs || "").replace(/(\d+)\s*$/, (d) => String(+d + 1).padStart(d.length, "0"));
    cfg.lzs.push(
      newLz({ heli: prev.heli, cs: cs !== prev.cs ? cs : "", seq: cfg.lzs.length, ground: prev.ground, name: "" }),
    );
    refreshLzCards();
    const cards = document.querySelectorAll(".lz-card");
    const last = cards[cards.length - 1];
    last?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    last?.querySelector(".lz-pos")?.focus();
  });
}

function refreshLzCards() {
  normalizeOrder();
  renderLzCards();
  saveCfg();
  if (sim.traj) exitSim();
  mission = computeMission();
  drawRoute(mission);
}

// ---------------------------------------------------------------------------
// Route & Marker
// ---------------------------------------------------------------------------

const routeEntities = [];
function clearRoute() {
  routeEntities.forEach((e) => viewer.entities.remove(e));
  routeEntities.length = 0;
}

function drawRoute(m) {
  clearRoute();
  if (!m || !m.ok || !cfg.routeShow) return;
  const add = (e) => routeEntities.push(viewer.entities.add(e));
  const pos = (p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat);
  const labelStyle = (text, color) => ({
    text,
    font: '700 13px "JetBrains Mono", monospace',
    fillColor: color,
    outlineColor: Cesium.Color.BLACK,
    outlineWidth: 4,
    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    pixelOffset: new Cesium.Cartesian2(0, -14),
    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
    showBackground: false,
  });
  const point = (color) => ({
    pixelSize: 9,
    color,
    outlineColor: Cesium.Color.BLACK,
    outlineWidth: 2,
    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
  });
  const cIp = Cesium.Color.fromCssColorString("#ffb347");
  const multi = m.legs.length > 1;
  for (const leg of m.legs) {
    const own = leg.i === m.ownIdx;
    const c = Cesium.Color.fromCssColorString(leg.color);
    const cRoute = multi ? c : Cesium.Color.fromCssColorString("#42e3a0");
    // Anflugweg (mit Kurve am IP), dann Abflug
    const pts = leg.path.pts.filter((_, k, a) => k % 4 === 0 || k === a.length - 1).map(pos);
    add({
      polyline: {
        positions: pts,
        clampToGround: true,
        width: own ? 3.5 : 2.5,
        material: new Cesium.PolylineDashMaterialProperty({ color: cRoute.withAlpha(0.9), dashLength: 24 }),
      },
    });
    add({
      polyline: {
        positions: [pos(leg.tgt), pos(geo.direct(leg.tgt.lat, leg.tgt.lon, leg.depTrue, 1500))],
        clampToGround: true,
        width: 2,
        material: new Cesium.PolylineDashMaterialProperty({ color: cRoute.withAlpha(0.6), dashLength: 10 }),
      },
    });
    // LZ-Kreis (Radius 25 m)
    const ring = [];
    for (let a = 0; a <= 360; a += 10) ring.push(pos(geo.direct(leg.tgt.lat, leg.tgt.lon, a, 25)));
    add({ polyline: { positions: ring, clampToGround: true, width: 3, material: c } });
    add({
      name: "marker",
      position: pos(leg.tgt),
      point: point(c),
      label: labelStyle(multi ? `${leg.name}${leg.cs ? "\n" + leg.cs : ""}` : "LZ", c),
    });
  }
  add({ name: "marker", position: pos(m.ip), point: point(cIp), label: labelStyle("IP", cIp) });
}

function flyToOverview(m, duration = 1.6) {
  if (!m || !m.ok) return;
  // Mittelpunkt aller Anflüge, Radius = größter Abstand; Panel links berücksichtigen
  const all = m.legs.flatMap((l) => [l.pathStart, l.ip, l.tgt]);
  const la = all.map((p) => p.lat),
    lo = all.map((p) => p.lon);
  const mid = { lat: (Math.min(...la) + Math.max(...la)) / 2, lon: (Math.min(...lo) + Math.max(...lo)) / 2 };
  const radius = Math.max(600, ...all.map((p) => geo.inverse(mid.lat, mid.lon, p.lat, p.lon).distance));
  const center = Cesium.Cartesian3.fromDegrees(mid.lon, mid.lat, 300);
  const w = scene.canvas.clientWidth || 1,
    h = scene.canvas.clientHeight || 1;
  const fovx = camera.frustum.fov;
  const fovy = w >= h ? 2 * Math.atan(Math.tan(fovx / 2) * (h / w)) : fovx;
  const panelW = $("panel").classList.contains("closed") || w < 860 ? 0 : 430;
  const usableFovX = 2 * Math.atan(Math.tan(fovx / 2) * ((w - panelW) / w));
  const pitch = -42 * DEG;
  const range = (radius / Math.sin(Math.min(usableFovX, fovy / Math.max(Math.sin(-pitch), 0.5)) / 2)) * 1.05;
  camera.flyToBoundingSphere(new Cesium.BoundingSphere(center, radius), {
    duration,
    offset: new Cesium.HeadingPitchRange(m.courseTrue * DEG, pitch, range),
    complete: () => {
      if (panelW) {
        const visW = 2 * range * Math.tan(fovx / 2);
        camera.moveLeft((panelW / 2 / w) * visW);
      }
    },
  });
}

let missionTimer;
function onMissionInput() {
  clearTimeout(missionTimer);
  missionTimer = setTimeout(() => {
    mission = computeMission();
    if (!sim.traj) drawRoute(mission);
    saveInputs();
    renderAreaList();
  }, 250);
}

/** Cockpitrahmen nur auf Wunsch – ohne Rahmen ist die Sicht nach vorn und unten frei */
function applyCockpitFrame() {
  document.body.classList.toggle("frame-on", !!cfg.cockpitFrame);
  if (cfg.cockpitFrame && heli) mountCockpit($("cockpit"), heli.def.cockpitStyle);
  else $("cockpit").innerHTML = "";
}

function saveInputs() {
  cfg.tgt = cfg.lzs[0]?.pos || "";
  cfg.ip = $("ipInput").value;
  cfg.course = readNumber("courseInput", cfg.course);
  cfg.dist = readNumber("distInput", cfg.dist);
  cfg.agl = readNumber("aglNum", cfg.agl);
  cfg.gs = readNumber("gsNum", cfg.gs);
  cfg.decel = readNumber("decel", cfg.decel);
  cfg.leadIn = readNumber("leadIn", cfg.leadIn);
  cfg.descRate = readNumber("descRate", cfg.descRate);
  cfg.obstacles = $("obstacles").checked;
  cfg.forestHeight = readNumber("forestHeight", cfg.forestHeight);
  for (const k of ["plSequence", "plAlternate", "plRemarks"]) cfg[k] = $(k).value;
  cfg.plDiameter = readNumber("plDiameter", cfg.plDiameter);
  saveCfg();
}

// ---------------------------------------------------------------------------
// Hubschrauber (3 Modelle: Rumpf + Rotoren)
// ---------------------------------------------------------------------------

let heli = null; // eigenes Luftfahrzeug (Modelle + Definition)
const pool = {}; // Muster -> [Promise<Modellsatz>] (wiederverwendet zwischen Starts)

async function createAircraft(type) {
  const def = getHelicopterDef(type);
  const load = (glb, shadows = Cesium.ShadowMode.ENABLED) =>
    Cesium.Model.fromGltfAsync({
      url: URL.createObjectURL(new Blob([glb], { type: "model/gltf-binary" })),
      upAxis: Cesium.Axis.Z,
      forwardAxis: Cesium.Axis.X,
      shadows,
      show: false,
    });
  const body = await load(def.body);
  // Rotoren werfen keinen Schatten (die transparente Rotorscheibe würde sonst eine volle Scheibe abbilden)
  const rotors = await Promise.all(def.rotors.map((r) => load(r.glb, Cesium.ShadowMode.DISABLED)));
  [body, ...rotors].forEach((m) => scene.primitives.add(m));
  return { type, def, body, rotors, models: [body, ...rotors] };
}

function acquire(type, k = 0) {
  pool[type] = pool[type] || [];
  if (!pool[type][k]) {
    pool[type][k] = createAircraft(type);
    pool[type][k].catch(() => (pool[type][k] = null));
  }
  return pool[type][k];
}
const ensureHeli = (type) => acquire(type, 0);

async function allPooled() {
  return (await Promise.all(Object.values(pool).flat().filter(Boolean).map((p) => p.catch(() => null)))).filter(Boolean);
}
async function hideAllAircraft() {
  (await allPooled()).forEach((a) => a.models.forEach((m) => (m.show = false)));
}

/** Modellsätze für alle Anflüge bereitstellen (gleiches Muster mehrfach = mehrere Instanzen) */
async function setupFleet(legs) {
  const count = {};
  const objs = [];
  for (const leg of legs) {
    const k = (count[leg.heli] = (count[leg.heli] ?? -1) + 1);
    objs.push(await acquire(leg.heli, k));
  }
  await hideAllAircraft();
  return objs;
}

// Beschriftung über den Luftfahrzeugen (Callsign, Muster, Ziel-LZ)
const labelColl = scene.primitives.add(new Cesium.LabelCollection({ scene }));
/** Beschriftung an Tag/NVG anpassen: unter dem Nachtsichtfilter wäre farbige Schrift auf dunklem Grund kaum lesbar */
function styleLabel(l, color) {
  const nvg = visual.mode === "nvg";
  l.fillColor = nvg ? Cesium.Color.WHITE : Cesium.Color.fromCssColorString(color);
  l.showBackground = !nvg;
  l.outlineWidth = nvg ? 4 : 3;
}
function styleLabels() {
  for (const ac of sim.fleet || []) if (ac.label) styleLabel(ac.label, ac.leg.color);
}
function makeLabel(leg, def) {
  const l = labelColl.add({
    text: `${leg.cs || leg.name}\n${def.name.split(" ")[0]} → ${leg.name}`,
    font: '700 14px "JetBrains Mono", monospace',
    fillColor: Cesium.Color.fromCssColorString(leg.color),
    outlineColor: Cesium.Color.BLACK,
    outlineWidth: 3,
    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
    showBackground: true,
    backgroundColor: new Cesium.Color(0, 0, 0, 0.5),
    backgroundPadding: new Cesium.Cartesian2(7, 4),
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
    pixelOffset: new Cesium.Cartesian2(0, -6),
    disableDepthTestDistance: Number.POSITIVE_INFINITY,
    scaleByDistance: new Cesium.NearFarScalar(300, 1, 12000, 0.65),
    show: false,
  });
  styleLabel(l, leg.color);
  return l;
}

const scratch = {
  enu: new Cesium.Matrix4(),
  rot: new Cesium.Matrix3(),
  m3: new Cesium.Matrix3(),
  m4: new Cesium.Matrix4(),
  body: new Cesium.Matrix4(),
  c3: new Cesium.Cartesian3(),
};

function bodyRotation(headingDeg, pitchDeg, rollDeg) {
  // Rz(90° - Kurs) · Ry(-Nick) · Rx(Roll) im ENU-System (x vorne, y links, z oben)
  const Rz = Cesium.Matrix3.fromRotationZ((90 - headingDeg) * DEG);
  const Ry = Cesium.Matrix3.fromRotationY(-pitchDeg * DEG);
  const Rx = Cesium.Matrix3.fromRotationX(rollDeg * DEG);
  const r = Cesium.Matrix3.multiply(Rz, Ry, new Cesium.Matrix3());
  return Cesium.Matrix3.multiply(r, Rx, r);
}

function updateHeliMatrices(ac, st, simT) {
  const pos = Cesium.Cartesian3.fromDegrees(st.lon, st.lat, st.alt);
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(pos, undefined, scratch.enu);
  const R = bodyRotation(st.heading, st.pitch, st.roll);
  const body = Cesium.Matrix4.multiply(
    enu,
    Cesium.Matrix4.fromRotationTranslation(R, Cesium.Cartesian3.ZERO),
    scratch.body,
  );
  if (!ac) return { pos, body };
  // eigene Matrix je Rumpf: Model übernimmt die Referenz, eine geteilte Matrix würde alle Rümpfe
  // an die Position des zuletzt berechneten Luftfahrzeugs setzen
  ac.body.modelMatrix = Cesium.Matrix4.clone(body, ac.bodyM || (ac.bodyM = new Cesium.Matrix4()));
  ac.def.rotors.forEach((r, i) => {
    const omega = (r.rpm / 60) * 2 * Math.PI * r.dir;
    let local = Cesium.Matrix3.IDENTITY;
    if (r.axis === "z") {
      local = Cesium.Matrix3.multiply(
        Cesium.Matrix3.fromRotationY((r.tiltDeg || 0) * DEG),
        Cesium.Matrix3.fromRotationZ(omega * simT + (r.phase || 0)),
        new Cesium.Matrix3(),
      );
    } else {
      local = Cesium.Matrix3.multiply(
        Cesium.Matrix3.fromRotationX(-(r.cantDeg || 0) * DEG),
        Cesium.Matrix3.fromRotationY(omega * simT),
        new Cesium.Matrix3(),
      );
    }
    const hubM = Cesium.Matrix4.fromRotationTranslation(local, Cesium.Cartesian3.fromArray(r.hub));
    ac.rotors[i].modelMatrix = Cesium.Matrix4.multiply(body, hubM, new Cesium.Matrix4());
  });
  return { pos, body: body.clone ? Cesium.Matrix4.clone(body) : body };
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16];
const sim = {
  traj: null,
  t: 0,
  playing: false,
  speedIdx: 2,
  last: performance.now(),
  view: "cockpit",
  hudOn: true,
  tube: false,
  head: { yaw: 0, pitch: -6, fov: 75 },
  clock0: Date.now(),
  orbit: { yaw: 25, pitch: 14, range: 70 },
  lzFov: 55,
  gTGT: 0,
  ralt: 0,
  raltT: 0,
  prevAlt: null,
  prevT: 0,
  vs: 0,
  frame: 0,
  lastSt: null,
  geoidN: 0,
};

function excludes() {
  return (sim.fleet || []).flatMap((ac) => ac.obj.models);
}

/**
 * Bodenhöhen (Höhensystem der Szene) + Hindernishöhen für beliebige Punkte aller Anflüge.
 * m = eigener Anflug (mit .legs); Punkte mit p.lz = Landezone (Oberfläche exakt bestimmen).
 */
async function sampleGroundForMission(m, pts, onStatus) {
  const wantTrees = cfg.trees && data.source !== "google"; // Google 3D Tiles enthalten Bewuchs bereits
  // OSM-Daten sofort parallel anfordern – Gelände wird währenddessen abgetastet
  prefetchOsm(m, {
    buildings: (data.source === "standard" && (cfg.buildings || cfg.obstacles)) || (data.source === "ion" && cfg.obstacles),
    obstacles: cfg.obstShow,
    trees: wantTrees,
  });
  onStatus("Gelände-Höhenprofil (AWS Terrain Tiles) …");
  const terr = await sampleTerrarium(pts, 14);
  let ground = terr.slice();
  let obstacles = new Array(pts.length).fill(-Infinity);
  let N = 0;
  const cartos = () => pts.map((p) => Cesium.Cartographic.fromDegrees(p.lon, p.lat));

  const withTimeout = (p, ms) =>
    Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("Zeitüberschreitung")), ms))]);

  if (data.source === "ion") {
    onStatus("Cesium World Terrain – Höhenprofil …");
    const cs = cartos();
    await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, cs);
    ground = cs.map((c, i) => (isFinite(c.height) ? c.height : terr[i]));
    const diffs = ground.map((g, i) => g - terr[i]).sort((a, b) => a - b);
    N = diffs[Math.floor(diffs.length / 2)];
    if (cfg.obstacles) {
      // Gebäudehöhen aus den OSM-Grundrissen (schnell, parallel geladen); nur wenn Overpass
      // nicht antwortet, wird das 3D-Tileset entlang der Route abgetastet (langsam).
      onStatus("OSM-Gebäude entlang der Route …");
      try {
        const gN = N;
        const fps = await buildingFootprints(m.legs, onStatus, (p) =>
          sampleTerrarium(p, 14).then((h) => h.map((x) => x + gN)),
        );
        obstacles = obstacleHeights(pts, fps);
      } catch (e) {
        console.warn("Overpass-Gebäude", e);
        if (data.tileset) {
          onStatus("OSM Buildings – Hindernisse entlang der Route …");
          try {
            const step = Math.max(1, Math.round(pts.length / 600));
            const sub = cartos().filter((_, i) => i % step === 0);
            const res = await withTimeout(scene.sampleHeightMostDetailed(sub, excludes()), 25000);
            res.forEach((c, k) => {
              if (c && isFinite(c.height)) {
                for (let j = k * step; j < Math.min((k + 1) * step, pts.length); j++)
                  obstacles[j] = Math.max(obstacles[j], c.height);
              }
            });
          } catch (e2) {
            console.warn("Hindernisabfrage", e2);
          }
        }
      }
    }
  } else if (data.source === "google") {
    onStatus("Google 3D Tiles – Oberfläche entlang der Route (kann etwas dauern) …");
    try {
      const step = Math.max(1, Math.round(pts.length / 500));
      const idx = pts.map((_, i) => i).filter((i) => i % step === 0 || i === pts.length - 1 || pts[i].lz);
      const sub = idx.map((i) => Cesium.Cartographic.fromDegrees(pts[i].lon, pts[i].lat));
      const res = await withTimeout(scene.sampleHeightMostDetailed(sub, excludes()), 90000);
      const diffs = [];
      res.forEach((c, k) => {
        if (c && isFinite(c.height)) diffs.push(c.height - terr[idx[k]]);
      });
      diffs.sort((a, b) => a - b);
      N = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 0;
      ground = terr.map((t) => t + N);
      res.forEach((c, k) => {
        if (!c || !isFinite(c.height)) return;
        for (let j = idx[k]; j < Math.min(idx[k] + step, pts.length); j++) {
          if (cfg.obstacles) obstacles[j] = Math.max(obstacles[j], c.height);
          else ground[j] = Math.min(ground[j], c.height);
        }
      });
      // Landezonen selbst: tatsächliche Oberfläche
      res.forEach((c, k) => {
        if (pts[idx[k]].lz && c && isFinite(c.height)) ground[idx[k]] = c.height;
      });
    } catch (e) {
      console.warn("Google-Höhen", e);
      toast("3D-Tiles-Höhen nicht vollständig verfügbar – Geländemodell wird verwendet.", true);
    }
  } else if (cfg.buildings || cfg.obstacles) {
    // Standard: OSM-Gebäude via Overpass
    try {
      await loadStandardBuildings(m.legs, onStatus);
      if (cfg.obstacles && data.osmFootprints.length) {
        obstacles = obstacleHeights(pts, data.osmFootprints);
      }
    } catch (e) {
      console.warn("Overpass", e);
      osmErrors.push("Gebäude");
    }
  }
  // Für die Seitenansicht: Gebäude (bzw. 3D-Oberfläche) getrennt von Bäumen, Masten, Leitungen
  const kinds = { bld: Float64Array.from(obstacles), tree: null, mast: null, wire: null };
  // Leitungen, Masten, Windräder und Bäume (OSM) – in allen Datenquellen
  if (cfg.obstShow || wantTrees) {
    try {
      await loadMissionObstacles(m, N, wantTrees, onStatus);
      const typed = data.obst?.profileTyped?.(pts);
      if (typed) Object.assign(kinds, typed);
      if (cfg.obstacles && typed) {
        obstacles = obstacles.map((x, i) => Math.max(x, typed.tree[i], typed.mast[i], typed.wire[i]));
      }
    } catch (e) {
      console.warn("Hindernisse", e);
      osmErrors.push("Hindernisse/Bäume");
    }
  }
  return { ground, obstacles, N, kinds };
}

/** Geländehöhen beliebiger Punkte: beste Quelle der gewählten Geodaten; N = Abstand zum AWS-Höhenmodell */
async function sampleTerrainBest(pts) {
  const terr = await sampleTerrarium(pts, 14);
  if (data.source !== "ion") return { ground: terr, N: 0 };
  try {
    const cs = pts.map((p) => Cesium.Cartographic.fromDegrees(p.lon, p.lat));
    await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, cs);
    const ground = cs.map((c, i) => (isFinite(c.height) ? c.height : terr[i]));
    const diffs = ground.map((g, i) => g - terr[i]).sort((a, b) => a - b);
    return { ground, N: diffs[Math.floor(diffs.length / 2)] };
  } catch (e) {
    console.warn("Cesium-Gelände", e);
    return { ground: terr, N: 0 };
  }
}

/**
 * Flüge ohne 3D-Aufbau berechnen (LZ-Prüfung, Briefing-Paket): nur Gelände und OSM-Daten.
 * m = Mission mit .legs; Rückgabe je Anflug wie computeFlight, zusätzlich N.
 */
async function planFlights(m, onStatus) {
  const { ds, all } = buildPaths(m.legs);
  onStatus("Gelände-Höhenprofil …");
  const { ground, N } = await sampleTerrainBest(all);
  const base = (p) => sampleTerrarium(p, 14).then((h) => h.map((x) => x + N));
  const kinds = { bld: null, tree: null, mast: null, wire: null };
  const [fps, ob] = await Promise.all([
    buildingFootprints(m.legs, onStatus, base).catch((e) => {
      console.warn("Overpass-Gebäude", e);
      osmErrors.push("Gebäude");
      return [];
    }),
    loadObstacles(scene, m, {
      trees: cfg.trees,
      obstacles: true,
      forestHeight: cfg.forestHeight,
      mobile: isMobile,
      render: false,
      heights: true,
      sampleGround: base,
      onStatus,
      extra: extraOf(m),
      data: areaOsm(
        m.legs,
        "obstacles",
        obstacleQuery(m, { obstacles: true, trees: cfg.trees, mobile: isMobile, extra: extraOf(m) }),
      ),
    }).catch((e) => {
      console.warn("Hindernisse", e);
      osmErrors.push("Hindernisse/Bäume");
      return null;
    }),
  ]);
  kinds.bld = obstacleHeights(all, fps);
  Object.assign(kinds, ob?.profileTyped(all) || {});
  const obstacles = all.map((_, i) =>
    cfg.obstacles ? Math.max(kinds.bld[i], kinds.tree?.[i] ?? -Infinity, kinds.mast?.[i] ?? -Infinity, kinds.wire?.[i] ?? -Infinity) : -Infinity,
  );
  const take = slicer({ ground, obstacles, kinds });
  return m.legs.map((leg) => {
    const A = take(leg.path.pts.length);
    const Dp = take(leg.dep.pts.length - 1);
    return { ...computeFlight(leg, A, Dp, ds), N };
  });
}

let obstKey = null;
const otherLegs = (m) => (m.legs || []).filter((l) => l.i !== m.i);
const extraOf = (m) => otherLegs(m).map((l) => ({ start: l.start, tgt: l.tgt }));
const obstBaseKey = (m, trees, obstacles = cfg.obstShow, extra = true) =>
  [m.start.lat, m.start.lon, m.tgt.lat, m.tgt.lon, trees, obstacles, cfg.forestHeight]
    .concat(extra ? extraOf(m).flatMap((e) => [e.tgt.lat.toFixed(5), e.tgt.lon.toFixed(5)]) : [])
    .map(String)
    .join(",");

// Benötigtes Gebiet (s, w, n, e) für alle Anflüge inkl. Hindernis-Korridor
function neededBox(legs, margin = 2000) {
  const pts = legs.flatMap((l) => [l.pathStart, l.start, l.ip, l.tgt, l.depEnd].filter(Boolean));
  const la = pts.map((p) => p.lat),
    lo = pts.map((p) => p.lon);
  const dLat = margin / 111320,
    dLon = margin / (111320 * Math.cos((la[0] * Math.PI) / 180));
  return [Math.min(...la) - dLat, Math.min(...lo) - dLon, Math.max(...la) + dLat, Math.max(...lo) + dLon];
}
// Planungsgebiet: ±3 km um die Landezonen
const AREA_MARGIN = 3000;
function lzBox(legs, margin) {
  const la = legs.map((l) => l.tgt.lat),
    lo = legs.map((l) => l.tgt.lon);
  const dLat = margin / 111320,
    dLon = margin / (111320 * Math.cos((la[0] * Math.PI) / 180));
  return [Math.min(...la) - dLat, Math.min(...lo) - dLon, Math.max(...la) + dLat, Math.max(...lo) + dLon];
}
// gespeichertes Gebiet, das die Landezonen (mit Rand) enthält
const areaFor = (legs) => findArea(lzBox(legs, AREA_MARGIN - 800));
/**
 * OSM-Daten aus dem gespeicherten Gebiet; deckt es die Route nicht vollständig ab, wird der Rest
 * (Korridor zum IP) zusätzlich online abgefragt und zusammengeführt (fällt das aus, nur Gebietsdaten).
 */
function areaOsm(legs, kind, liveQ) {
  const area = areaFor(legs);
  if (!area) return undefined;
  const a = areaData(area, kind);
  if (!liveQ || findArea(neededBox(legs)) === area) return a;
  const live = overpassQuery(liveQ, () => {}, 60000).catch(() => ({ elements: [] }));
  return Promise.all([a, live]).then(([x, y]) => {
    const seen = new Set();
    const elements = [];
    for (const el of [...(x.elements || []), ...(y.elements || [])]) {
      const k = el.type + el.id;
      if (seen.has(k)) continue;
      seen.add(k);
      elements.push(el);
    }
    return { elements };
  });
}

/** Startet die Overpass-Abfragen sofort (Ergebnis wird geteilt/zwischengespeichert) */
function prefetchOsm(m, { buildings = true, obstacles = true, trees = cfg.trees } = {}) {
  const legs = m.legs || [m];
  const quiet = (p) => p && p.catch(() => {});
  const bq = buildingQuery(legs.map(buildingPolygon));
  const q = obstacleQuery(m, { obstacles, trees, mobile: isMobile, extra: extraOf(m) });
  if (areaFor(legs)) {
    if (buildings) quiet(areaOsm(legs, "buildings", bq));
    quiet(areaOsm(legs, "obstacles", q));
    return;
  }
  if (buildings) quiet(overpassQuery(bq));
  if (q) quiet(overpassQuery(q, () => {}, 95000));
}

// Gebäudekorridor: ±300 m entlang der Route, 900 m um die LZ (Array [lat, lon])
function buildingPolygon(m) {
  const c = m.courseStart;
  const L = m.length;
  const tgtSide = Math.max(L - 1100, 0);
  const at = (s, off, side) => {
    const p = geo.direct(m.start.lat, m.start.lon, c, s);
    return off ? geo.direct(p.lat, p.lon, c + side * 90, off) : p;
  };
  const sFrom = Math.max(0, L - 20000);
  const poly = [];
  poly.push(at(sFrom, 300, -1), at(tgtSide, 300, -1), at(Math.max(L - 700, 0), 900, -1));
  for (let a = -90; a <= 90; a += 15) poly.push(geo.direct(m.tgt.lat, m.tgt.lon, c + a, 900));
  poly.push(at(Math.max(L - 700, 0), 900, 1), at(tgtSide, 300, 1), at(sFrom, 300, 1));
  return poly.map((p) => [p.lat, p.lon]);
}
const routeKey = (m) =>
  `${m.start.lat.toFixed(5)},${m.start.lon.toFixed(5)},${m.tgt.lat.toFixed(5)},${m.tgt.lon.toFixed(5)}`;
const legsKey = (legs) => legs.map(routeKey).join("|");

/** Nur Gebäudegrundrisse (ohne 3D) aller Anflüge; mit sampleGround inkl. Bodenhöhen für das Höhenprofil */
let fpCache = { key: null, list: null };
async function buildingFootprints(legs, onStatus, sampleGround = null) {
  const rk = legsKey(legs);
  // 3D-Gebäude der Standardquelle: Bodenhöhen passen nur, solange diese Quelle aktiv ist
  if (osmKey === rk && data.osmFootprints?.length && (!sampleGround || data.source === "standard")) return data.osmFootprints;
  const key = rk + (sampleGround ? ":g" + data.source : ":");
  // Grundrisse ohne Bodenhöhen: jeder Eintrag zu diesen Routen passt
  if (fpCache.key === key || (!sampleGround && fpCache.key?.split(":")[0] === rk)) return fpCache.list;
  const res = await loadOsmBuildings(legs.map(buildingPolygon), sampleGround, onStatus, {
    build3d: false,
    data: areaOsm(legs, "buildings", buildingQuery(legs.map(buildingPolygon))),
  });
  fpCache = { key, list: res.footprints };
  return res.footprints;
}

/** Hindernisdaten für die Plate: aus dem geladenen Anflug oder nur als 2D-Daten (schnell) */
const plateObst = new Map();
async function plateObstacles(m, onStatus) {
  const base = obstBaseKey(m, cfg.trees, true, false);
  if (data.obst && obstKey?.startsWith(obstBaseKey(m, cfg.trees, true) + ",")) return data.obst.plate;
  if (plateObst.has(base)) return plateObst.get(base);
  const r = await loadObstacles(scene, m, {
    trees: cfg.trees,
    obstacles: true,
    forestHeight: cfg.forestHeight,
    mobile: isMobile,
    render: false,
    onStatus,
    data: areaOsm([m], "obstacles", obstacleQuery(m, { obstacles: true, trees: cfg.trees, mobile: isMobile })),
  });
  plateObst.set(base, r.plate);
  return r.plate;
}

async function loadMissionObstacles(m, N, trees, onStatus) {
  const key = [obstBaseKey(m, trees), data.source, Math.round(N)].join(",");
  if (obstKey === key && data.obst) return;
  if (data.obst) {
    data.obst.destroy();
    data.obst = null;
  }
  data.obst = await loadObstacles(scene, m, {
    trees,
    obstacles: cfg.obstShow,
    forestHeight: cfg.forestHeight,
    mobile: isMobile,
    shadows: cfg.shadows && !isMobile,
    sampleGround: (p) => sampleTerrarium(p, 14).then((h) => h.map((x) => x + N)),
    onStatus,
    extra: extraOf(m),
    data: areaOsm(
      m.legs || [m],
      "obstacles",
      obstacleQuery(m, { obstacles: cfg.obstShow, trees, mobile: isMobile, extra: extraOf(m) }),
    ),
  });
  obstKey = key;
  const c = data.obst.counts;
  console.info(`Hindernisse: ${c.obstacles} Masten/Objekte, ${c.spans} Spannfelder, ${c.trees} Bäume`);
}

// Kurze Zusammenfassung der geladenen OSM-Daten
function osmSummary() {
  const parts = [];
  if (data.source === "standard" && cfg.buildings)
    parts.push(`${data.osmFootprints.length.toLocaleString("de-DE")} Gebäude`);
  if (data.obst) {
    const c = data.obst.counts;
    if (cfg.obstShow) parts.push(`${c.obstacles} Masten/Hindernisse`);
    if (c.trees) parts.push(`${c.trees.toLocaleString("de-DE")} Bäume`);
  }
  return parts.length ? `OSM: ${parts.join(" · ")}` : "";
}

let osmKey = null;
let osmErrors = [];
async function loadStandardBuildings(legs, onStatus) {
  const key = legsKey(legs);
  if (osmKey === key && data.osm) {
    data.osm.show = cfg.buildings;
    return;
  }
  if (data.osm) {
    scene.primitives.remove(data.osm);
    data.osm = null;
    data.osmFootprints = [];
  }
  const res = await loadOsmBuildings(legs.map(buildingPolygon), (pts) => sampleTerrarium(pts, 14), onStatus, {
    data: areaOsm(legs, "buildings", buildingQuery(legs.map(buildingPolygon))),
  });
  data.osmFootprints = res.footprints;
  if (res.primitive) {
    data.osm = scene.primitives.add(res.primitive);
    data.osm.show = cfg.buildings;
  }
  osmKey = key;
}

// ---------------------------------------------------------------------------
// Target Approach Plate
// ---------------------------------------------------------------------------

/** Auswahl „LZ für Plate“ im Panel und im Plate-Fenster */
function refreshPlateLzSelect(legs) {
  const opts = legs
    .map((l) => `<option value="${l.i}">${l.i + 1} · ${escapeHtml(l.name)}${l.cs ? " · " + escapeHtml(l.cs) : ""}</option>`)
    .join("");
  for (const id of ["plLzSel", "plLzDlg"]) {
    const el = $(id);
    if (!el) continue;
    if (el.innerHTML !== opts) el.innerHTML = opts;
    if (!legs.some((l) => l.i === cfg.plLzIdx)) cfg.plLzIdx = legs[0]?.i ?? 0;
    el.value = String(cfg.plLzIdx);
  }
  $("plLzRow").hidden = legs.length < 2;
  $("plLzDlg").hidden = legs.length < 2;
}

/** Reihenfolge am IP (für SEQUENCE, falls nicht eingetragen) */
const ipOrder = (m) => [...m.legs].sort((a, b) => a.ipT - b.ipT || a.seq - b.seq || a.i - b.i);
/** SEQUENCE: Anflugreihenfolge am IP als Callsigns (ohne Callsign: LZ-Name) */
function autoSequence(m) {
  return ipOrder(m)
    .map((l) => l.cs || l.name)
    .join(" › ");
}
/** Chalk-Nummer = Reihenfolge am IP */
const chalkOf = (m, leg) => ipOrder(m).indexOf(leg) + 1;

/** OSM-Gebäude und Hindernisse eines Anflugs in 2D (Plate, LZ-Prüfung) */
async function obstacles2d(m, status) {
  prefetchOsm({ ...m, legs: [m] }, { buildings: true, obstacles: true, trees: cfg.trees });
  const [fps, ob] = await Promise.all([
    buildingFootprints([m], status).catch((e) => {
      console.warn(e);
      osmErrors.push("Gebäude");
      return [];
    }),
    plateObstacles({ ...m, legs: [m] }, status).catch((e) => {
      console.warn(e);
      osmErrors.push("Hindernisse/Bäume");
      return {};
    }),
  ]);
  return {
    buildings: fps || [],
    lzTrees: ob.lzTrees || [],
    towers: ob.towers || [],
    points: ob.points || [],
    spans: ob.spans || [],
    wires: ob.wires || [],
  };
}

/** Alle Angaben für die Plate eines Anflugs (Kartenhintergrund noch offen, siehe applyPlateMap) */
async function plateData(mAll, m, status) {
  // Für die Plate reicht 2D: Satellitenbild + OSM-Grundrisse/Hindernisse, kein 3D-Aufbau
  const elevP = sampleTerrarium([m.tgt], 14).catch(() => [NaN]);
  const obstacles = await obstacles2d(m, status);
  const [elev] = await elevP;
  return {
    header: {
      callsign: m.cs,
      sequence: cfg.plSequence || (mAll.legs.length > 1 ? autoSequence(mAll) : ""),
      alternate: cfg.plAlternate,
      lz: m.name,
      grid: geo.toMgrs(m.tgt.lat, m.tgt.lon),
      elev: isFinite(elev) ? `${Math.round(elev / FT)} ft` : "—",
      remarks: cfg.plRemarks,
    },
    tgt: m.tgt,
    ip: m.ip,
    courseTrue: m.courseTrue,
    courseMag: m.courseMag,
    depMag: m.depMag,
    depTrue: m.depTrue,
    eteSec: m.ete,
    // weitere LZs (gleicher IP) zur Orientierung / Deconfliction
    others: mAll.legs
      .filter((l) => l !== m)
      .map((l) => ({
        lat: l.tgt.lat,
        lon: l.tgt.lon,
        name: l.name,
        cs: l.cs,
        depTrue: l.depTrue,
        depMag: l.depMag,
        courseTrue: l.courseTrue,
        heli: l.heli,
        chalk: chalkOf(mAll, l),
      })),
    heli: m.heli,
    chalk: chalkOf(mAll, m),
    goAround: cfg.plGoAround,
    show: plShow(),
    unit: UNIT(),
    astro: plateAstro(m),
    lzDiameter: Math.max(10, cfg.plDiameter || 60),
    obstacles,
  };
}
function plateSources(P) {
  // Luftbild-Kacheln von Google oder vom eigenen WMS (Einfarbige Sperrbilder gelten bei Google als Fehlschlag)
  const note = (d, msg) => {
    if (d.errors.length < 3 && !d.errors.includes(msg)) d.errors.push(msg);
  };
  P.tileSource = async (x, y, z, d) => {
    const g = P.useWms
      ? await wmsTile(x, y, z, (msg) => note(d, `WMS: ${msg}`))
      : await googleTile(x, y, z, (msg) => note(d, `Google: ${msg}`));
    d.google[g ? "ok" : "fail"]++;
    return g;
  };
  if (globe.show) P.capture = captureGlobe;
}

async function makePlate() {
  saveInputs();
  const mAll = computeMission();
  if (!mAll.ok) return toast(mAll.error || "Eingaben prüfen", true);
  const m = mAll.legs.find((l) => l.i === cfg.plLzIdx) || mAll;
  $("plateBtn").disabled = true;
  try {
    loading("Approach Plate", "OSM-Gebäude und Hindernisse werden geladen …");
    osmErrors = [];
    const P = await plateData(mAll, m, (t) => loading(null, t));
    loading(false);
    $("plateDlg").showModal();
    pauseRendering(true);
    plateSources(P);
    await applyPlateMap(P);
    lastPlate = P;
    $("plMapDlg").value = cfg.plMap;
    const res = await renderPlate($("plateCanvas"), P, (t) => ($("plateStatus").textContent = t));
    if (res.cancelled) return;
    lastVector = res.vector;
    const diagTxt = plateDiag(res);
    if (diagTxt) console.info(diagTxt);
    if (!res.tilesOk) osmErrors.push(cfg.plMap === "topo" || cfg.plMap === "osm" ? "Kartenkacheln" : "Luftbild");
    $("plateStatus").textContent = [
      osmErrors.length ? `⚠ Nicht geladen: ${osmErrors.join(", ")} – bitte erneut erstellen` : "",
      diagTxt,
    ]
      .filter(Boolean)
      .join(" · ");
    plateName = `TAP_${(m.name || "LZ").replace(/[^\w-]+/g, "_")}`;
  } catch (e) {
    console.error(e);
    loading(false);
    toast("Plate konnte nicht erstellt werden: " + (e.message || e), true, 7000);
  } finally {
    $("plateBtn").disabled = false;
  }
}
let plateName = "TAP";

/** Kurzdiagnose der Luftbildquellen für die Statuszeile (nur bei Luftbild-Hintergrund) */
function plateDiag(res) {
  const dg = res.diag;
  if (!res.aerial || !dg) return "";
  const n = (o) => (o.ok + o.fail ? `${o.ok}/${o.ok + o.fail}` : "–");
  const parts = [`${lastPlate?.aerialName || "Google"} ${n(dg.google)}`];
  if (dg.capture) parts.push(`Aufnahme ${dg.capture - (dg.captureBlank || 0)}/${dg.capture}`);
  return `Luftbild-Kacheln: ${parts.join(", ")}${dg.errors.length ? " · " + dg.errors.join(" · ") : ""}`;
}
let lastPlate = null;
let lastVector = null;

function plateDataUrl() {
  try {
    return $("plateCanvas").toDataURL("image/png");
  } catch {
    toast("Export nicht möglich (Luftbild-Server erlaubt keinen Export).", true);
    return null;
  }
}

/** Flugwege (Anflug + Abflug) aller Anflüge abtasten; all = alle Punkte hintereinander */
function buildPaths(legs) {
  const ds = clamp(Math.max(...legs.map((l) => l.length)) / 1500, 15, 60);
  const segs = [];
  for (const leg of legs) {
    leg.path = makePath([leg.pathStart, leg.ip, leg.tgt], ds, turnRadius(leg.gs));
    leg.dep = makePath([leg.tgt, leg.depEnd], ds);
    leg.path.pts[leg.path.pts.length - 1].lz = true;
    segs.push(leg.path.pts, leg.dep.pts.slice(1));
  }
  return { ds, all: segs.flat() };
}
/** Höhen aus der gemeinsamen Abtastung der Reihe nach je Teilstrecke entnehmen */
function slicer({ ground, obstacles, kinds }) {
  let off = 0;
  return (len) => {
    const sl = (a) => (a ? Array.from(a.slice(off, off + len)) : null);
    const r = {
      g: ground.slice(off, off + len),
      o: obstacles.slice(off, off + len),
      k: { bld: sl(kinds.bld), tree: sl(kinds.tree), mast: sl(kinds.mast), wire: sl(kinds.wire) },
    };
    off += len;
    return r;
  };
}

/** Flugbahn eines Anflugs aus den Bodenprofilen A (Anflug) und Dp (Abflug); ohne 3D-Szene nutzbar */
function computeFlight(leg, A, Dp, ds) {
  const gTGT = A.g[A.g.length - 1];
  // Bodenreferenz Anflug; die LZ selbst gilt als hindernisfrei.
  // Anflughöhe gilt über Grund; Bäume, Wald, Gebäude und Leitungen werden nur mit
  // OBST_OVER (ca. 10 ft) Abstand überflogen statt mit der vollen Anflughöhe.
  // (+1 m: die Glättung darf das Profil um bis zu 1 m unterschreiten)
  const over = (g, o) => Math.max(g, o + OBST_OVER + 1 - leg.agl);
  const raw = Float64Array.from(A.g.map((g, i) => over(g, A.o[i])));
  raw[raw.length - 1] = gTGT;
  let G = smoothGroundProfile(raw, ds, leg.gs);
  let level = null,
    levelExcess = 0;
  if (cfg.profileMode === "level") {
    // Konstante Höhe über der LZ; über höherem Gelände nie tiefer als die Anflughöhe über Grund
    const lp = levelProfile(G, gTGT, leg.agl, leg.agl);
    G = lp.G;
    level = lp.level;
    levelExcess = lp.maxExcess;
  }
  // Abflug: geländefolgend ab der LZ
  const rawD = Float64Array.from([gTGT, ...Dp.g.map((g, i) => Math.max(g, Dp.o[i]))]);
  const Gd = smoothGroundProfile(Float64Array.from([gTGT, ...Dp.g.map((g, i) => over(g, Dp.o[i]))]), ds, leg.gs);
  const params = {
    path: leg.path,
    sIP: leg.leadIn,
    gs: leg.gs,
    agl: leg.agl,
    decelDist: leg.decel,
    hoverH: leg.hoverH,
    hoverStay: leg.hoverStay,
    hoverTime: 3,
    descentRate: leg.descRate,
    profile: { ds, G },
    groundTime: leg.ground,
    dep: leg.dep,
    depProfile: { ds, G: Gd },
    obstProfile: { ds, H: Float64Array.from(A.g.map((g, i) => Math.max(g, A.o[i]))) },
    depObst: { ds, H: rawD },
    gTGT,
  };
  const traj = buildTrajectory(params);
  // Seitenansicht: Strecke s (m ab Start), Gelände und Hindernisoberkanten je Art
  const prof = {
    s: [...leg.path.pts.map((p) => p.s), ...leg.dep.pts.slice(1).map((p) => leg.path.length + p.s)],
    g: [...A.g, ...Dp.g],
    k: Object.fromEntries(
      Object.keys(A.k).map((key) => [key, A.k[key] && Dp.k[key] ? [...A.k[key], ...Dp.k[key]] : null]),
    ),
  };
  const losArg = { prof, traj, gTGT, D: leg.path.length, clearR: (cfg.plDiameter || 60) / 2 };
  return { leg, params, traj, gTGT, prof, level, levelExcess, losArg, vis: lzVisibility(losArg) };
}

/** „ab 1,24 NM (0:55 vor der LZ)“ */
function sightText(vis) {
  if (!vis) return "—";
  if (vis.always) return "ab IP durchgehend sichtbar";
  if (!vis.from) return "aus dem Anflug nicht sichtbar";
  return `ab ${(vis.from.dist / UNIT().f).toFixed(2).replace(".", ",")} ${UNIT().lbl} (${geo.fmtTime(vis.from.t)} vor der LZ)`;
}

async function startMission() {
  saveInputs();
  mission = computeMission();
  if (!mission.ok) {
    toast(mission.error || "Eingaben prüfen", true);
    return;
  }
  const m = mission;
  $("startBtn").disabled = true;
  setPlaying(false);
  // vorherigen Anflug vollständig beenden (sonst bleiben dessen Luftfahrzeuge stehen)
  if (sim.traj || sim.fleet?.length) exitSim();
  try {
    loading("Mission wird vorbereitet", "Geodaten werden initialisiert …");
    if (data.source !== cfg.source) await setupData();
    loading(null, m.legs.length > 1 ? `${m.legs.length} Luftfahrzeuge werden vorbereitet …` : "Hubschrauber wird geladen …");
    const objs = await setupFleet(m.legs);

    // Flugwege aller Luftfahrzeuge (Anflug mit Kurve am IP + Abflug) und Bodenprofile in einem Durchgang
    const { ds, all } = buildPaths(m.legs);
    osmErrors = [];
    const { ground, obstacles, N, kinds } = await sampleGroundForMission(m, all, (t) => loading(null, t));
    sim.geoidN = N;
    loading(null, "Flugbahnen werden berechnet …");
    const take = slicer({ ground, obstacles, kinds });
    let levelWarn = "";
    await hideAllAircraft();
    labelColl.removeAll();
    osSource.entities.removeAll();
    sim.fleet = m.legs.map((leg, k) => {
      const A = take(leg.path.pts.length);
      const Dp = take(leg.dep.pts.length - 1);
      const fl = computeFlight(leg, A, Dp, ds);
      const { params, traj, gTGT, prof, vis } = fl;
      if (fl.levelExcess > 1 && leg.i === m.ownIdx)
        levelWarn = `⚠ Gelände/Hindernisse auf der Route: Höhe ${Math.round((fl.level - N) / FT)} ft MSL lokal um bis zu ${Math.round(fl.levelExcess / FT)} ft angehoben (Mindesthöhe ${Math.round(leg.agl / FT)} ft über Grund)`;
      const obj = objs[k];
      return {
        leg,
        obj,
        traj,
        osArrow: makeOvershootArrow(leg, Dp.g, gTGT, ds),
        prof, // Seitenansicht
        vis, // Sicht auf die LZ
        own: leg.i === m.ownIdx,
        gTGT,
        gTGT0: gTGT,
        lift: 0,
        lastSt: null,
        tgtCarto: Cesium.Cartographic.fromDegrees(leg.tgt.lon, leg.tgt.lat),
        label: makeLabel(leg, obj.def),
        hubZ: Math.max(...obj.def.rotors.filter((r) => r.axis === "z").map((r) => r.hub[2]), 3),
        params,
      };
    });
    sim.ownAc = sim.fleet.find((a) => a.own);
    // AC_LINGER s nach dem Abheben endet die Animation eines Luftfahrzeugs (es bleibt eingefroren stehen)
    for (const a of sim.fleet) a.tEnd = isFinite(a.traj.times.liftoff) ? Math.min(a.traj.total, a.traj.times.liftoff + AC_LINGER) : a.traj.total;
    sim.missionAll = m;
    setFocus(sim.ownAc, false);
    sim.total = Math.max(...sim.fleet.map((a) => a.tEnd));
    applyCockpitFrame();
    analyzeTraffic();
    sim.t = 0;
    sim.prevAlt = null;
    sim.ralt = m.agl;
    drawRoute(m);
    // Simulationsuhr: eingegebene Zeit gilt für IP-Überflug oder Landung
    const refMs = approachRefDate().getTime();
    sim.clock0 = refMs - (cfg.apRef === "lz" ? sim.traj.times.landed : sim.traj.times.ip) * 1000;
    skyfx.setLocation(m.tgt);
    skyfx.setTime(new Date(sim.clock0));
    const a0 = skyfx.astro;
    if (a0) {
      if (a0.sun.alt < -6 && visual.mode === "day") setMode("nvg");
      else if (a0.sun.alt > 0 && visual.mode === "nvg") setMode("day");
    }
    buildTimelineMarks();
    buildTrafficBox();
    buildFocusSel();
    document.body.classList.add("sim");
    $("controls").hidden = false;
    $("telemetry").hidden = false;
    setView(sim.view);
    // Kacheln für den Startpunkt laden lassen
    loading("Geodaten werden geladen", "Luftbilder und Gelände am Startpunkt …");
    await waitForTiles(
      15000,
      Cesium.Cartographic.fromDegrees(m.pathStart.lon, m.pathStart.lat),
      sim.ownAc.traj.sample(0, sim.ownAc.gTGT).groundRef,
    );
    loading(false);
    closePanel();
    setPlaying(true);
    const sight = `LZ in Sicht: ${sightText(sim.ownAc.vis)}`;
    const info = `${heli.def.name}${m.cs ? " " + m.cs : ""}: Anflug ${geo.fmtCourse(m.courseMag)}°M, ${(m.dist / UNIT().f).toFixed(1)} ${UNIT().lbl}, ${Math.round(m.agl / FT)} ft AGL, ${Math.round(m.gs / KT)} kt\n${sight}`;
    const sep = trafficSummary();
    if (osmErrors.length)
      toast(
        `⚠ OSM-Server ausgelastet – nicht geladen: ${osmErrors.join(", ")}. Beim nächsten Start wird es erneut versucht.`,
        true,
        9000,
      );
    else if (levelWarn) toast(`${info}\n${levelWarn}`, true, 9000);
    else toast([info, sep.text || osmSummary()].filter(Boolean).join("\n"), sep.warn, sep.text ? 10000 : 7000);
  } catch (e) {
    console.error(e);
    loading(false);
    toast("Fehler: " + (e.message || e), true, 8000);
  } finally {
    $("startBtn").disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Verkehr / Deconfliction
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Fokus: Kamera, HUD und Telemetrie folgen einem wählbaren Luftfahrzeug
// ---------------------------------------------------------------------------

// Overshoot heading im 3D-Bild: Pfeil von der LZ in Abflugrichtung, sichtbar solange das
// Luftfahrzeug in der LZ steht bzw. schwebt (Briefing: wer fliegt wohin ab)
const osSource = new Cesium.CustomDataSource("overshoot");
viewer.dataSources.add(osSource);
const OS_FROM = 28,
  OS_TO = 320; // m ab LZ-Mitte
function makeOvershootArrow(leg, depGround, gTGT, ds) {
  const g = (d) => {
    const f = d / ds;
    const k = Math.min(Math.floor(f), depGround.length - 1);
    const a = k <= 0 ? gTGT : depGround[k - 1],
      b = depGround[Math.min(k, depGround.length - 1)] ?? a;
    return isFinite(a) && isFinite(b) ? a + (b - a) * (f - k) : gTGT;
  };
  const pts = [];
  for (let d = OS_FROM; d <= OS_TO; d += 12) {
    const p = geo.direct(leg.tgt.lat, leg.tgt.lon, leg.depTrue, d);
    // knapp über Grund, an der LZ etwas höher (über dem Rumpf sichtbar)
    pts.push(Cesium.Cartesian3.fromDegrees(p.lon, p.lat, Math.max(g(d), gTGT - 30) + 5));
  }
  const c = Cesium.Color.fromCssColorString(leg.color);
  const tip = geo.direct(leg.tgt.lat, leg.tgt.lon, leg.depTrue, OS_TO + 15);
  const e = osSource.entities.add({
    show: false,
    polyline: {
      positions: pts,
      width: 26,
      arcType: Cesium.ArcType.NONE,
      material: new Cesium.PolylineArrowMaterialProperty(c.withAlpha(0.95)),
      depthFailMaterial: new Cesium.PolylineArrowMaterialProperty(c.withAlpha(0.45)),
    },
    position: Cesium.Cartesian3.fromDegrees(tip.lon, tip.lat, Math.max(g(OS_TO), gTGT - 30) + 8),
    label: {
      text: `${leg.cs || leg.name}  ${geo.fmtCourse(leg.depMag)}°M`,
      font: '700 15px "JetBrains Mono", monospace',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      showBackground: true,
      backgroundColor: c.withAlpha(0.55),
      backgroundPadding: new Cesium.Cartesian2(7, 4),
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      scaleByDistance: new Cesium.NearFarScalar(300, 1, 8000, 0.6),
    },
  });
  return e;
}
function updateOvershootArrows() {
  for (const ac of sim.fleet) {
    if (!ac.osArrow) continue;
    const T = ac.traj.times;
    ac.osArrow.show = sim.t >= T.hover && sim.t < T.liftoff + 2 && !capturing;
  }
}

const AC_LINGER = 20; // s nach dem Abheben bis zum Einfrieren
const CAM_TRANS_MS = 2500; // Dauer der Kamerafahrt zur LZ

function setFocus(ac, ui = true) {
  if (!ac) return;
  sim.focusAc = ac;
  sim.camFrom = null;
  heli = ac.obj;
  sim.traj = ac.traj;
  sim.mission = { ...sim.missionAll, ...ac.leg, legs: sim.missionAll.legs, ownIdx: sim.missionAll.ownIdx };
  sim.tgtCarto = ac.tgtCarto;
  sim.lastSt = ac.lastSt;
  sim.prevAlt = null;
  setProfileAc(ac);
  sim.orbit.range = chaseRange();
  ac.endHandled = sim.t > ac.tEnd;
  if (!ui) return;
  buildTimelineMarks();
  $("focusSel").value = String(sim.fleet.indexOf(ac));
  document.querySelectorAll("#trafficList .tr-row, #trafficOwn").forEach((r) => r.classList.toggle("focus", +r.dataset.f === sim.fleet.indexOf(ac)));
  drawRoute(sim.mission);
  toast(`Ansicht: ${ac.leg.cs || ac.leg.name} (${ac.obj.def.name.split(" ")[0]} → ${ac.leg.name})${ac.own ? " · eigene Maschine" : ""}`, false, 2500);
}
function cycleFocus(d = 1) {
  if (!sim.fleet || sim.fleet.length < 2) return;
  const i = sim.fleet.indexOf(sim.focusAc);
  setFocus(sim.fleet[(i + d + sim.fleet.length) % sim.fleet.length]);
}
function buildFocusSel() {
  const sel = $("focusSel");
  sel.innerHTML = sim.fleet
    .map((a, i) => `<option value="${i}">${a.own ? "★ " : ""}${escapeHtml(a.leg.cs || a.leg.name)} → ${escapeHtml(a.leg.name)}</option>`)
    .join("");
  sel.value = String(sim.fleet.indexOf(sim.focusAc));
  $("focusWrap").hidden = sim.fleet.length < 2;
}
/** Fokus-Maschine 20 s nach dem Abheben eingefroren: Kamera zur Landezone */
function checkFocusEnd() {
  const ac = sim.focusAc;
  if (!ac) return;
  const ended = sim.t > ac.tEnd;
  if (ended && !ac.endHandled) {
    ac.endHandled = true;
    if (sim.view === "cockpit" || sim.view === "chase") {
      sim.camFrom = { pos: Cesium.Cartesian3.clone(camera.positionWC), dir: Cesium.Cartesian3.clone(camera.directionWC), t0: performance.now() };
      setView("lz");
    }
  } else if (!ended) ac.endHandled = false;
}

const SEP_RED = 50,
  SEP_AMBER = 100; // m

/** Für jedes andere Luftfahrzeug: geringster Abstand zum eigenen und Annäherung an die eigene LZ */
function analyzeTraffic() {
  for (const ac of sim.fleet) if (!ac.own) ac.sep = separation(sim.ownAc, ac);
}
/** geringster Abstand zweier Luftfahrzeuge im Ablauf und nahe der LZ des ersten */
function separation(own, ac) {
  const kx = Math.cos(own.leg.tgt.lat * DEG) * 111320;
  let min = Infinity,
    tMin = 0,
    lzMin = Infinity,
    tLz = 0;
  const T = Math.min(own.tEnd, ac.tEnd);
  for (let t = 0; t <= T; t += 0.5) {
    const a = own.traj.sample(t, own.gTGT),
      b = ac.traj.sample(t, ac.gTGT);
    const dx = (b.lon - a.lon) * kx,
      dy = (b.lat - a.lat) * 111320;
    // am Boden oder gemeinsam in Reihe auf dem Weg zum IP (geplanter Abstand) zählt nicht als Konflikt
    if (!(a.onGround && b.onGround) && !(a.phaseIndex === 0 && b.phaseIndex === 0)) {
      const d = Math.hypot(dx, dy, b.alt - a.alt);
      if (d < min) {
        min = d;
        tMin = t;
      }
    }
    // fremdes Luftfahrzeug nahe der eigenen LZ, während man selbst anfliegt, steht oder abhebt
    if (a.phaseIndex >= 2 && a.phaseIndex <= 7 && !b.onGround) {
      const h = Math.hypot((b.lon - own.leg.tgt.lon) * kx, (b.lat - own.leg.tgt.lat) * 111320);
      if (h < lzMin) {
        lzMin = h;
        tLz = t;
      }
    }
  }
  return { min, tMin, lzMin, tLz };
}

const fmtDist = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / UNIT().f).toFixed(2)} ${UNIT().lbl}`);
const sepClass = (d) => (d < SEP_RED ? "red" : d < SEP_AMBER ? "amber" : "");

function trafficSummary() {
  const others = sim.fleet.filter((a) => !a.own && a.sep);
  if (!others.length) return { text: "", warn: false };
  let warn = false;
  const parts = others.map((a) => {
    const s = a.sep;
    if (s.min < SEP_RED || s.lzMin < SEP_RED) warn = true;
    let t = `${a.leg.cs || a.leg.name}: min. ${fmtDist(s.min)} (${geo.fmtTime(s.tMin)})`;
    if (s.lzMin < SEP_AMBER) t += `, an eigener LZ ${fmtDist(s.lzMin)} (${geo.fmtTime(s.tLz)})`;
    return (s.min < SEP_RED || s.lzMin < SEP_RED ? "⚠ " : "") + t;
  });
  return { text: "Deconfliction – " + parts.join(" · "), warn };
}

function buildTrafficBox() {
  const others = sim.fleet.filter((a) => !a.own);
  $("traffic").hidden = !others.length;
  if (!others.length) return;
  $("trafficList").innerHTML = others
    .map(
      (a, k) => `<div class="tr-row" data-k="${k}" data-f="${sim.fleet.indexOf(a)}" title="Klicken: Anflug dieser Maschine ansehen" style="--lzc:${a.leg.color}">
        <b>${escapeHtml(a.leg.cs || a.leg.name)}</b><span class="tr-type">${escapeHtml(a.obj.def.name.split(" ")[0])} → ${escapeHtml(a.leg.name)}</span>
        <span class="tr-live">—</span>
        <span class="tr-min ${sepClass(Math.min(a.sep.min, a.sep.lzMin))}">min ${fmtDist(a.sep.min)} · ${geo.fmtTime(a.sep.tMin)}${a.sep.lzMin < SEP_AMBER ? ` · an LZ ${fmtDist(a.sep.lzMin)}` : ""}</span>
      </div>`,
    )
    .join("");
}

function updateTrafficBox() {
  const own = sim.ownAc?.lastSt;
  if (!own || $("traffic").hidden) return;
  const rows = $("trafficList").children;
  const others = sim.fleet.filter((a) => !a.own);
  const kx = Math.cos(own.lat * DEG) * 111320;
  others.forEach((a, k) => {
    const el = rows[k]?.querySelector(".tr-live");
    if (!el) return;
    const b = a.lastSt;
    if (!b || sim.t > a.tEnd) {
      el.textContent = b ? "eingefroren" : "—";
      return;
    }
    const dx = (b.lon - own.lon) * kx,
      dy = (b.lat - own.lat) * 111320;
    const d = Math.hypot(dx, dy);
    const brg = (Math.atan2(dx, dy) / DEG + 360) % 360;
    const clock = Math.round((((brg - own.heading) % 360) + 360) % 360 / 30) || 12;
    const dAlt = Math.round((b.alt - own.alt) / FT / 10) * 10;
    el.textContent = `${fmtDist(d)} · ${clock} Uhr · ${dAlt >= 0 ? "+" : ""}${dAlt} ft · ${b.onGround ? "am Boden" : b.phase}`;
    el.className = "tr-live " + sepClass(Math.hypot(d, b.alt - own.alt));
  });
  // unter die Telemetrie rücken, wenn diese sichtbar ist
  const tel = $("telemetry");
  const telVis = !tel.hidden && getComputedStyle(tel).opacity !== "0";
  $("traffic").style.top = telVis ? `${Math.round(tel.getBoundingClientRect().bottom + 8)}px` : "";
}

// Wartet, bis die Kacheln am Startpunkt geladen sind und das gerenderte Gelände
// dem Höhenprofil entspricht (sonst würde der Flug in einer groben Kachel „stecken“).
function waitForTiles(maxMs, carto, expected) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let calm = 0;
    const check = () => {
      const loaded = globe.show ? globe.tilesLoaded : data.tileset ? data.tileset.tilesLoaded : true;
      let near = true;
      if (globe.show && carto && isFinite(expected)) {
        const h = globe.getHeight(carto);
        near = isFinite(h) && Math.abs(h - expected) < 15;
      }
      // Sobald das Gelände am Startpunkt stimmt, nach spätestens 4 s losfliegen –
      // entfernte Kacheln laden während des Vorlaufs zum IP nach.
      const t = performance.now() - t0;
      // Google 3D: länger auf die Kacheln warten (sonst stehen grobe Vorstufen im Bild)
      calm = near && (loaded || t > (globe.show ? 4000 : 10000)) ? calm + 1 : 0;
      if (calm > 8 || t > maxMs) resolve();
      else requestAnimationFrame(check);
    };
    setTimeout(check, 400);
  });
}

function buildTimelineMarks() {
  const tr = sim.traj;
  const el = $("marks");
  const mk = (t, l, cls = "") =>
    t <= sim.total ? `<i class="${cls}" style="left:${((t / sim.total) * 100).toFixed(2)}%" data-l="${l}"></i>` : "";
  el.innerHTML =
    (tr.times.ip > 0.5 ? mk(tr.times.ip, "IP") : "") +
    (sim.focusAc?.vis?.from && !sim.focusAc.vis.always ? mk(sim.focusAc.vis.from.tAbs, "SICHT") : "") +
    mk(tr.times.decel, "DEC", "dec") +
    mk(tr.times.landed, "LDG", "dec") +
    (isFinite(tr.times.liftoff) ? mk(tr.times.liftoff, "DEP") : "") +
    sim.fleet
      .filter((a) => !a.own && a.sep && Math.min(a.sep.min, a.sep.lzMin) < SEP_AMBER)
      .map((a) => {
        const s = a.sep;
        const t = s.min <= s.lzMin ? s.tMin : s.tLz;
        return mk(t, "⚠", "warn " + sepClass(Math.min(s.min, s.lzMin)));
      })
      .join("");
  $("totalLbl").textContent = geo.fmtTime(sim.total);
}

function setPlaying(p) {
  sim.playing = p && !!sim.traj;
  if (sim.playing && sim.traj && sim.t >= sim.total - 0.01) sim.t = 0;
  $("playBtn").textContent = sim.playing ? "❚❚" : "▶";
  sim.last = performance.now();
}

function setSpeed(idx) {
  sim.speedIdx = clamp(idx, 0, SPEEDS.length - 1);
  $("speedLbl").textContent = `${SPEEDS[sim.speedIdx]}×`;
}

// ---------------------------------------------------------------------------
// Kameras
// ---------------------------------------------------------------------------

let setViewSeg;
function setView(v) {
  sim.view = v;
  setViewSeg && setViewSeg(v);
  document.body.classList.remove("view-cockpit", "view-chase", "view-lz", "view-free");
  document.body.classList.add("view-" + v);
  scene.screenSpaceCameraController.enableInputs = v === "free" || !sim.traj;
  if (v !== "free") camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
  updateTube();
  updateRouteVisibility();
}

function updateRouteVisibility() {
  // Im Cockpit zeigt das HUD die Marker – Beschriftungen am Boden ausblenden
  routeEntities.forEach((e) => {
    if (e.label) e.label.show = !(sim.view === "cockpit" && sim.hudOn);
  });
}

function setCameraFov(deg) {
  camera.frustum.fov = clamp(deg, 15, 110) * DEG;
}

function pxPerDegree() {
  const c = scene.canvas;
  const w = c.clientWidth,
    h = c.clientHeight;
  const fr = camera.frustum;
  const fovy = fr.fovy ?? fr.fov;
  const f = h / 2 / Math.tan(fovy / 2);
  return { f, w, h, ppd: f * Math.tan(DEG) };
}

function project(world) {
  const { f, w, h } = pxPerDegree();
  const v = Cesium.Cartesian3.subtract(world, camera.positionWC, new Cesium.Cartesian3());
  const x = Cesium.Cartesian3.dot(v, camera.rightWC);
  const y = Cesium.Cartesian3.dot(v, camera.upWC);
  const z = Cesium.Cartesian3.dot(v, camera.directionWC);
  if (z <= 0.5) return { x: w / 2 + x * 1000, y: h / 2 - y * 1000, visible: false };
  return { x: w / 2 + (f * x) / z, y: h / 2 - (f * y) / z, visible: true };
}

let capturing = false;

// Während die Plate offen ist, rendert der 3D-Globus nicht – sonst blockiert er auf
// schwacher Grafik (z. B. Dienst-PC/VDI ohne GPU) den Kachelabruf der Plate.
let renderPaused = false;
function pauseRendering(on) {
  if (on === renderPaused) return;
  renderPaused = on;
  viewer.useDefaultRenderLoop = !on;
}

/**
 * Aufnahme des 3D-Globus senkrecht von oben (orthografisch, Kurs oben) für die Plate –
 * nutzt dieselben Luftbilder, die der Globus anzeigt.
 */
async function captureGlobe(center, courseDeg, wM, hM) {
  const cam = camera;
  const saved = {
    frustum: cam.frustum.clone(),
    pos: cam.positionWC.clone(),
    dir: cam.directionWC.clone(),
    up: cam.upWC.clone(),
    fog: scene.fog.enabled,
    atmo: globe.showGroundAtmosphere,
    sky: scene.skyAtmosphere ? scene.skyAtmosphere.show : false,
    nvg: visual.stage.enabled,
    shadows: viewer.shadows,
    entities: viewer.entities.show,
    lighting: globe.enableLighting,
  };
  const hidden = [];
  const hide = (p) => {
    if (p && p.show) {
      p.show = false;
      hidden.push(p);
    }
  };
  capturing = true;
  skyfx.suspended = true;
  const loop = viewer.useDefaultRenderLoop;
  viewer.useDefaultRenderLoop = true;
  try {
    (sim.fleet || []).forEach((ac) => ac.obj.models.forEach(hide));
    hide(labelColl);
    hide(data.osm);
    hide(data.tileset);
    (data.obst?.primitives || []).forEach(hide);
    viewer.entities.show = false;
    scene.fog.enabled = false;
    globe.showGroundAtmosphere = false;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = false;
    visual.stage.enabled = false;
    viewer.shadows = false;
    globe.enableLighting = false;
    const W = scene.canvas.width,
      H = scene.canvas.height;
    const aspect = W / H;
    const width = Math.max(wM, hM * aspect) * 1.03;
    cam.frustum = new Cesium.OrthographicFrustum({ width, aspectRatio: aspect, near: 1, far: 1e7 });
    const [g] = await sampleTerrarium([center], 12).catch(() => [500]);
    cam.setView({
      destination: Cesium.Cartesian3.fromDegrees(center.lon, center.lat, (g || 0) + 5000),
      orientation: { heading: courseDeg * DEG, pitch: -Math.PI / 2, roll: 0 },
    });
    await new Promise((resolve) => {
      const t0 = performance.now();
      let calm = 0;
      const tick = () => {
        calm = globe.tilesLoaded ? calm + 1 : 0;
        if ((calm > 10 && performance.now() - t0 > 800) || performance.now() - t0 > 25000) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const shot = await new Promise((resolve) => {
      const remove = scene.postRender.addEventListener(() => {
        remove();
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        c.getContext("2d").drawImage(scene.canvas, 0, 0);
        resolve(c);
      });
      scene.requestRender();
    });
    return { canvas: shot, mpp: width / W };
  } finally {
    cam.frustum = saved.frustum;
    cam.setView({ destination: saved.pos, orientation: { direction: saved.dir, up: saved.up } });
    scene.fog.enabled = saved.fog;
    globe.showGroundAtmosphere = saved.atmo;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = saved.sky;
    visual.stage.enabled = saved.nvg;
    viewer.shadows = saved.shadows;
    viewer.entities.show = saved.entities;
    globe.enableLighting = saved.lighting;
    hidden.forEach((p) => (p.show = true));
    capturing = false;
    skyfx.suspended = false;
    viewer.useDefaultRenderLoop = loop;
  }
}

function updateCamera(st, mats) {
  if (capturing) return;
  const v = sim.view;
  if (v === "free") return;
  if (v === "cockpit") {
    setCameraFov(sim.head.fov);
    const eye = Cesium.Matrix4.multiplyByPoint(
      mats.body,
      Cesium.Cartesian3.fromArray(heli.def.eye),
      new Cesium.Cartesian3(),
    );
    const look = Cesium.Matrix3.multiply(
      Cesium.Matrix3.fromRotationZ(-sim.head.yaw * DEG),
      Cesium.Matrix3.fromRotationY(-sim.head.pitch * DEG),
      new Cesium.Matrix3(),
    );
    const dirB = Cesium.Matrix3.multiplyByVector(look, Cesium.Cartesian3.UNIT_X, new Cesium.Cartesian3());
    const upB = Cesium.Matrix3.multiplyByVector(look, Cesium.Cartesian3.UNIT_Z, new Cesium.Cartesian3());
    const direction = Cesium.Matrix4.multiplyByPointAsVector(mats.body, dirB, new Cesium.Cartesian3());
    const up = Cesium.Matrix4.multiplyByPointAsVector(mats.body, upB, new Cesium.Cartesian3());
    camera.setView({ destination: eye, orientation: { direction, up } });
    return;
  }
  let camPos, target;
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(mats.pos);
  if (v === "chase") {
    setCameraFov(60);
    const az = (st.heading + 180 + sim.orbit.yaw) * DEG;
    const el = sim.orbit.pitch * DEG;
    const r = sim.orbit.range;
    const off = new Cesium.Cartesian3(
      r * Math.cos(el) * Math.sin(az),
      r * Math.cos(el) * Math.cos(az),
      r * Math.sin(el) + 3,
    );
    camPos = Cesium.Matrix4.multiplyByPoint(enu, off, new Cesium.Cartesian3());
    target = Cesium.Matrix4.multiplyByPoint(enu, new Cesium.Cartesian3(0, 0, 3), new Cesium.Cartesian3());
  } else {
    // LZ-Beobachter: 45 m links der Anflugachse, 15 m vor der LZ
    setCameraFov(sim.lzFov);
    const m = sim.mission;
    const p0 = geo.direct(m.tgt.lat, m.tgt.lon, m.courseTrue + 180, 15);
    const p = geo.direct(p0.lat, p0.lon, m.courseTrue - 90, 45);
    sim.lzEyeCarto = Cesium.Cartographic.fromDegrees(p.lon, p.lat);
    let gh = globe.show ? globe.getHeight(sim.lzEyeCarto) : sim.lzEyeH;
    if (!isFinite(gh)) gh = sim.focusAc.gTGT;
    camPos = Cesium.Cartesian3.fromDegrees(p.lon, p.lat, gh + 1.8);
    target =
      sim.t > sim.focusAc.tEnd
        ? // Maschine ist weg: Blick auf die Landezone
          Cesium.Cartesian3.fromDegrees(m.tgt.lon, m.tgt.lat, sim.focusAc.gTGT + 2)
        : Cesium.Matrix4.multiplyByPoint(enu, new Cesium.Cartesian3(0, 0, 3), new Cesium.Cartesian3());
  }
  // Kamera nicht unter die Oberfläche
  const cc = Cesium.Cartographic.fromCartesian(camPos);
  const gh = globe.show ? globe.getHeight(cc) : undefined;
  if (isFinite(gh) && cc.height < gh + 2) {
    cc.height = gh + 2;
    camPos = Cesium.Cartographic.toCartesian(cc);
  }
  let direction = Cesium.Cartesian3.normalize(
    Cesium.Cartesian3.subtract(target, camPos, new Cesium.Cartesian3()),
    new Cesium.Cartesian3(),
  );
  // weiche Kamerafahrt (z. B. zurück zur Landezone, wenn die Maschine ausgeblendet wird)
  const tr = sim.camFrom;
  if (tr) {
    const k = clamp((performance.now() - tr.t0) / CAM_TRANS_MS, 0, 1);
    const e = k * k * (3 - 2 * k);
    if (k >= 1) sim.camFrom = null;
    else {
      camPos = Cesium.Cartesian3.lerp(tr.pos, camPos, e, new Cesium.Cartesian3());
      direction = Cesium.Cartesian3.normalize(Cesium.Cartesian3.lerp(tr.dir, direction, e, new Cesium.Cartesian3()), direction);
    }
  }
  const upW = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(camPos, new Cesium.Cartesian3());
  const right = Cesium.Cartesian3.normalize(
    Cesium.Cartesian3.cross(direction, upW, new Cesium.Cartesian3()),
    new Cesium.Cartesian3(),
  );
  const up = Cesium.Cartesian3.cross(right, direction, new Cesium.Cartesian3());
  camera.setView({ destination: camPos, orientation: { direction, up } });
}

// ---------------------------------------------------------------------------
// Frame-Update
// ---------------------------------------------------------------------------

const labelPos = new Cesium.Cartesian3();
scene.preUpdate.addEventListener(() => {
  const now = performance.now();
  const dt = Math.min((now - sim.last) / 1000, 0.25);
  sim.last = now;
  if (!sim.traj || !heli) return;
  if (sim.playing) {
    sim.t += dt * SPEEDS[sim.speedIdx];
    if (sim.t >= sim.total) {
      sim.t = sim.total;
      setPlaying(false);
      if (capture.recording) setTimeout(stopRecording, 1500);
    }
  }
  sim.frame++;
  if (!capturing) {
    skyfx.setTime(new Date(sim.clock0 + sim.t * 1000));
    const sh = cfg.shadows && visual.mode === "day" && skyfx.astro && skyfx.astro.sun.alt > 1;
    if (viewer.shadows !== sh) viewer.shadows = sh;
  }
  const inCockpit = sim.view === "cockpit";
  let ownMats = null;
  for (const ac of sim.fleet) {
    // nach Ende des Abflugs (tEnd) bleibt ein Luftfahrzeug eingefroren stehen
    const tAc = Math.min(sim.t, ac.tEnd, ac.traj.total);
    const st = ac.traj.sample(tAc, ac.gTGT);
    // Sicherheitsnetz: liegt das gerenderte Gelände (z. B. noch grobe Kachel) über der
    // geplanten Flughöhe, wird die Darstellung sanft angehoben statt „unter die Erde“ zu fliegen.
    let lift = 0;
    if (globe.show && (st.phaseIndex < 3 || st.phaseIndex >= 7)) {
      const gr = globe.getHeight(Cesium.Cartographic.fromDegrees(st.lon, st.lat));
      if (isFinite(gr)) lift = Math.max(0, gr + Math.max(3, 0.5 * st.agl) - st.alt);
    }
    ac.lift += (lift - ac.lift) * Math.min(1, dt * (lift > ac.lift ? 6 : 1.5));
    if (ac.lift > 0.05) st.alt += ac.lift;
    ac.lastSt = st;
    const mats = updateHeliMatrices(ac.obj, st, tAc);
    const visible = !capturing && !(ac === sim.focusAc && inCockpit);
    ac.obj.models.forEach((x) => (x.show = visible));
    ac.label.show = visible && cfg.labels;
    if (ac.label.show) {
      Cesium.Matrix4.multiplyByPoint(mats.body, new Cesium.Cartesian3(0, 0, ac.hubZ + 1.5), labelPos);
      ac.label.position = labelPos;
    }
    if (ac === sim.focusAc) ownMats = mats;
  }
  checkFocusEnd();
  updateOvershootArrows();
  const st = sim.focusAc.lastSt;
  sim.lastSt = st;
  updateCamera(st, ownMats);

  // Steig-/Sinkrate (gefiltert)
  if (sim.prevAlt != null && sim.t !== sim.prevT) {
    const vs = (((st.alt - sim.prevAlt) / (sim.t - sim.prevT)) * 60) / FT;
    if (isFinite(vs)) sim.vs += (vs - sim.vs) * 0.1;
  }
  sim.prevAlt = st.alt;
  sim.prevT = sim.t;
});

// Höhenabfragen außerhalb des Render-Durchlaufs (10 Hz):
// Radarhöhe, Bodenhöhe der LZ (endgültige Kachelauflösung) und LZ-Beobachter.
function safeSampleHeight(carto) {
  try {
    return scene.sampleHeightSupported ? scene.sampleHeight(carto, excludes()) : undefined;
  } catch {
    return undefined;
  }
}
setInterval(() => {
  const st = sim.lastSt;
  if (!sim.traj || !st) return;
  const carto = Cesium.Cartographic.fromDegrees(st.lon, st.lat);
  let g = safeSampleHeight(carto);
  if (!isFinite(g) && globe.show) g = globe.getHeight(carto);
  const r = isFinite(g) ? st.alt - g : NaN;
  // unplausible Messung (Loch/fehlende Kachel) -> geplante Höhe über Grund
  sim.ralt = isFinite(r) && r > -5 && r < 1500 ? Math.max(0, r) : Math.max(0, st.alt - st.groundRef);

  // Bodenhöhe an jeder LZ an die gerenderte Oberfläche angleichen (nahe der LZ)
  for (const ac of sim.fleet) {
    const s = ac.lastSt;
    if (!s || s.distToGo >= 1500 || (s.phaseIndex >= 7 && s.distFromLz > 400)) continue;
    let h = globe.show ? globe.getHeight(ac.tgtCarto) : safeSampleHeight(ac.tgtCarto);
    if (ac.own && globe.show && data.osm && data.osm.show) {
      // Gebäudegrundfläche direkt an der LZ? Dann nicht auf das Dach setzen.
      const hs = safeSampleHeight(ac.tgtCarto);
      if (isFinite(hs) && isFinite(h) && Math.abs(hs - h) < 1.5) h = hs;
    }
    // Nur kleine Korrekturen gegenüber dem geplanten Wert zulassen (Schutz vor fehlerhaften Kacheln)
    if (isFinite(h) && Math.abs(h - ac.gTGT0) < 15) ac.gTGT += (h - ac.gTGT) * (sim.playing ? 0.35 : 1);
  }
  if (sim.frame % 3 === 0) updateTrafficBox();
  if (sim.view === "lz" && !globe.show && sim.lzEyeCarto) {
    const h = safeSampleHeight(sim.lzEyeCarto);
    if (isFinite(h)) sim.lzEyeH = h;
  }
}, 100);

scene.postRender.addEventListener(() => {
  if (!sim.traj || !sim.lastSt) {
    hud.clear();
    return;
  }
  const st = sim.lastSt;
  const m = sim.mission;
  const tr = sim.traj;
  const { ppd, w, h } = pxPerDegree();

  if (sim.view === "cockpit") {
    const vb = Math.max(w / 1600, h / 900);
    moveCockpit($("cockpit"), sim.head.yaw, sim.head.pitch, ppd / vb);
  }

  const showHud = sim.hudOn && (sim.view === "cockpit" || sim.view === "chase");
  if (sim.frame % 5 === 0) updateTelemetry(st);
  $("timeline").value = String(Math.round((sim.t / sim.total) * 1000));
  $("timeLbl").textContent = geo.fmtTime(sim.t);
  if (!showHud) {
    hud.clear();
    return;
  }
  const gT = sim.focusAc.gTGT;
  const tgtW = Cesium.Cartesian3.fromDegrees(m.tgt.lon, m.tgt.lat, gT + 1);
  const ipW = Cesium.Cartesian3.fromDegrees(m.ip.lon, m.ip.lat, st.groundRef);
  const fut = tr.sample(Math.min(sim.t + 2.5, tr.total), gT);
  const fpvW = Cesium.Cartesian3.fromDegrees(fut.lon, fut.lat, fut.alt + (heli.def.eye[2] - 0));
  const brg = geo.inverse(st.lat, st.lon, m.tgt.lat, m.tgt.lon).course1;
  let message = null;
  if (tr.times.ip > 0.5 && sim.t > tr.times.ip && sim.t < tr.times.ip + 4)
    message = `PASSING IP: X-${Math.max(1, Math.round((tr.times.hover - tr.times.ip) / 60))}`;
  else if (sim.t > tr.times.decel && sim.t < tr.times.decel + 3) message = "VERZÖGERN";
  else if (sim.t > tr.times.landed && sim.t < tr.times.landed + 5) message = m.hoverStay > 0 ? "HOVER" : "SAFE DOWN";
  else if (sim.t >= tr.times.landed + 5 && sim.t < tr.times.liftoff)
    message = `GROUND TIME ${Math.ceil(tr.times.liftoff - sim.t)} s`;
  else if (sim.t >= tr.times.liftoff && sim.t < tr.times.liftoff + 4)
    message = `LIFT OFF · ${geo.fmtCourse(m.depMag)}°M`;
  // Hindernisse voraus (Warnung + Symbole im HUD)
  let hazard = null;
  const hazardMarks = [];
  if (data.obst && cfg.obstShow) {
    for (const hz of data.obst.hazards) {
      const ahead = hz.s - st.s;
      if (ahead < -30) continue;
      if (ahead > 4000) break;
      // Leitungskreuzungen und Objekte direkt auf der Route; Masten neben der Route nur als Symbol
      const close = hz.kind === "wire" || Math.abs(hz.v || 0) < (hz.kind === "tower" ? 60 : 150);
      if (!hazard && close && ahead > 80 && ahead < 2800)
        hazard = { ...hz, dist: ahead, aglFt: (hz.top - hz.ground) / FT };
      if (hazardMarks.length < 8 && ahead > 0 && ahead < 2500)
        hazardMarks.push({
          screen: project(Cesium.Cartesian3.fromDegrees(hz.lon, hz.lat, hz.top)),
          label: hz.label,
          aglFt: (hz.top - hz.ground) / FT,
          est: hz.est,
        });
    }
  }
  hud.draw({
    hazard,
    hazardMarks,
    st: { ...st, heading: st.heading - m.variation },
    full: sim.view === "cockpit",
    nvg: visual.mode === "nvg",
    ralt: sim.ralt,
    altMsl: st.alt - sim.geoidN,
    vs: sim.vs,
    ete: Math.max(0, tr.times.hover - sim.t),
    bearingTgt: brg - m.variation,
    pxPerDeg: ppd,
    unit: UNIT(),
    headYaw: sim.view === "cockpit" ? sim.head.yaw : 0,
    headPitch: sim.view === "cockpit" ? sim.head.pitch : 0,
    aglCmdFt: st.agl / FT,
    tgtScreen: project(tgtW),
    ipScreen: project(ipW),
    fpvScreen: sim.view === "cockpit" ? project(fpvW) : null,
    message,
    astro: hudAstro(m),
  });
});

/** Sonne/Mond für das HUD (Kursband) und Warnungen */
function hudAstro(m) {
  const s = skyfx.state;
  if (!s) return null;
  const a = s.astro;
  let warn = null;
  if (s.nvg && a.sun.alt > -4) warn = a.sun.alt > 0 ? "NVG ÜBERSTEUERT – TAGESLICHT" : "NVG – HELLE DÄMMERUNG";
  else if (s.nvg && s.abc < 0.75) warn = `NVG GAIN ↓ ${Math.round((1 - s.abc) * 100)}% – MOND IM SICHTFELD`;
  else if (!s.nvg && s.glare > 0.3) warn = `BLENDUNG – SONNE ${Math.round(s.sunAngle)}° VON BLICKRICHTUNG`;
  return {
    sun: { az: a.sun.az - m.variation, alt: a.sun.alt },
    moon: { az: a.moon.az - m.variation, alt: a.moon.alt, illum: a.moon.illum, waxing: a.moon.waxing },
    warn,
  };
}

function updateTelemetry(st) {
  const m = sim.mission;
  $("tPhase").textContent = st.phase;
  $("tGs").textContent = Math.round(st.gs / KT);
  $("tRalt").textContent = Math.round(sim.ralt / FT);
  $("tAlt").textContent = Math.round((st.alt - sim.geoidN) / FT);
  $("tHdg").textContent = geo.fmtCourse(st.heading - m.variation);
  const tm = sim.traj.times;
  const dep = st.phaseIndex >= 6;
  $("tDist").textContent = ((dep ? st.distFromLz : st.distToGo) / UNIT().f).toFixed(2);
  $("tEte").textContent = geo.fmtTime(
    Math.max(0, sim.t < tm.hover ? tm.hover - sim.t : sim.t < tm.liftoff ? tm.liftoff - sim.t : 0),
  );
  const s = skyfx.state;
  if (s) {
    const a = s.astro;
    const v = m.variation;
    const hd = (az) => relText(az - st.heading).replace("links", "L").replace("rechts", "R");
    const h = hudAstro(m);
    $("tAstro").innerHTML =
      `<span class="clk">${fmtClock(new Date(sim.clock0 + sim.t * 1000), cfg.apTz, true)}</span>` +
      `<span>☀ ${fmtAz(a.sun.az - v)}°M ${Math.round(a.sun.alt)}° · ${hd(a.sun.az)}</span>` +
      `<span>☾ ${fmtAz(a.moon.az - v)}°M ${Math.round(a.moon.alt)}° · ${Math.round(a.moon.illum * 100)} % · ${hd(a.moon.az)}</span>` +
      (h && h.warn ? `<span class="w">⚠ ${h.warn}</span>` : "");
  }
}

// ---------------------------------------------------------------------------
// Höhenprofil als Seitenansicht (Gelände, Hindernisse, Flugweg, Position)
// ---------------------------------------------------------------------------
const profView = new ProfileView($("profileCanvas"));
$("pfLegend").innerHTML =
  PROFILE_LEGEND.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("") +
  `<span><i style="background:#42e3a0"></i>Flugweg</span>` +
  `<span title="Balken unter dem Profil: Sicht vom Cockpit auf die LZ (Gelände, Wald, Gebäude)"><i style="background:linear-gradient(90deg,${SIGHT_COLORS.off} 50%,${SIGHT_COLORS.on} 50%)"></i>LZ verdeckt/sichtbar</span>`;
function setProfileAc(ac) {
  if (!ac?.prof) return;
  profView.setData(ac, { unit: UNIT(), N: sim.geoidN || 0, sIP: ac.leg.leadIn, D: ac.leg.path.length });
  updateProfileVis();
}
function updateProfileVis() {
  const on = !!cfg.profileShow && !!sim.focusAc?.prof;
  $("profileBox").hidden = !on;
  $("profBtn").classList.toggle("on", !!cfg.profileShow);
  if (on) drawProfile();
}
function toggleProfile() {
  cfg.profileShow = !cfg.profileShow;
  saveCfg();
  updateProfileVis();
}
/** Abstand über Gelände bzw. höchstem Hindernis an der aktuellen Position */
function profileClearance(ac, st) {
  const P = ac.prof;
  const n = P.s.length;
  // nächster Profilpunkt (s steigt monoton, Abtastung gleichmäßig)
  const ds = n > 1 ? P.s[1] - P.s[0] : 1;
  let i = Math.min(n - 1, Math.max(0, Math.round(st.s / ds)));
  while (i > 0 && P.s[i] - st.s > ds / 2) i--;
  while (i < n - 1 && st.s - P.s[i] > ds / 2) i++;
  let top = P.g[i],
    kind = "Gelände";
  for (const [k, lbl] of [
    ["bld", "Gebäude"],
    ["tree", "Bäume"],
    ["mast", "Mast"],
    ["wire", "Leitung"],
  ]) {
    const v = P.k[k]?.[i];
    if (v != null && isFinite(v) && v > top) {
      top = v;
      kind = lbl;
    }
  }
  return { clr: st.alt - top, kind };
}
function drawProfile() {
  const ac = sim.focusAc;
  if (!ac?.prof || $("profileBox").hidden) return;
  const st = ac.lastSt;
  profView.draw(st);
  if (!st) return;
  const { clr, kind } = profileClearance(ac, st);
  const cs = escapeHtml(ac.leg.cs || ac.leg.name);
  const onGround = st.onGround || st.agl < 1;
  const tm = ac.traj.times;
  const see = ac.vis?.at && st.t >= tm.ip && st.t < tm.hover ? ac.vis.at(st.t) : null;
  const seeTxt = see == null ? "" : ` · <span class="${see ? "see" : "warn"}">LZ ${see ? "sichtbar" : "verdeckt"}</span>`;
  $("pfInfo").innerHTML = onGround
    ? `${cs} · am Boden`
    : `${cs} · ${Math.round((st.alt - (sim.geoidN || 0)) / FT)} ft MSL · ${kind === "Gelände" ? "über Grund" : "über " + kind} <span class="${clr < 10 * FT + 1 && kind !== "Gelände" ? "warn" : ""}">${Math.round(clr / FT)} ft</span>${seeTxt}`;
}
scene.postRender.addEventListener(() => {
  if (sim.traj && cfg.profileShow && sim.frame % 3 === 0) drawProfile();
});
window.addEventListener("resize", () => cfg.profileShow && drawProfile());
$("profBtn").addEventListener("click", toggleProfile);
$("pfClose").addEventListener("click", toggleProfile);

// ---------------------------------------------------------------------------
// Screenshot & Video (nach dem HUD-Listener registriert, damit das HUD mit drauf ist)
// ---------------------------------------------------------------------------

const capture = createCapture(scene);
const missionTag = () => {
  const m = sim.mission || mission;
  return ((m?.cs || m?.name || "LZ") + "").replace(/[^\w-]+/g, "_");
};
const captureName = () => `IP2TGT_${missionTag()}_${geo.fmtTime(sim.t).replace(":", "-")}`;

async function takeScreenshot() {
  if (!sim.traj) return;
  $("shotBtn").disabled = true;
  try {
    const ok = await capture.shot(captureName());
    toast(ok ? "Screenshot gespeichert" : "Screenshot nicht möglich", !ok);
  } catch (e) {
    console.error(e);
    toast("Screenshot nicht möglich: " + (e.message || e), true);
  } finally {
    $("shotBtn").disabled = false;
  }
}

async function toggleRecording() {
  if (capture.recording) return stopRecording();
  if (!sim.traj) return;
  if (!capture.supportsVideo()) return toast("Videoaufnahme wird von diesem Browser nicht unterstützt.", true, 6000);
  try {
    sim.t = 0;
    sim.prevAlt = null;
    const name = `IP2TGT_${missionTag()}_Anflug`;
    await capture.startVideo(name);
    setPlaying(true);
    $("recBtn").classList.add("rec");
    $("recBtn").title = "Aufnahme beenden und speichern (V)";
    toast(
      `Aufnahme läuft (${SPEEDS[sim.speedIdx]}× Zeitraffer) – endet automatisch nach der Landung. Ansicht, NVG und HUD lassen sich währenddessen umschalten.`,
      false,
      6000,
    );
  } catch (e) {
    console.error(e);
    toast("Videoaufnahme nicht möglich: " + (e.message || e), true, 6000);
  }
}

async function stopRecording() {
  if (!capture.recording) return;
  $("recBtn").classList.remove("rec");
  $("recBtn").title = "Anflug als Video aufnehmen (V)";
  const size = await capture.stopVideo();
  toast(size ? `Video gespeichert (${(size / 1048576).toFixed(1)} MB)` : "Video leer – nichts gespeichert", !size);
}

function updateTube() {
  const on = sim.tube && visual.mode === "nvg" && sim.view === "cockpit";
  document.body.classList.toggle("tube", on);
  if (on) {
    const { f } = pxPerDegree();
    document.body.style.setProperty("--tube-r", `${Math.round(f * Math.tan(20 * DEG))}px`);
  }
  $("tubeBtn").classList.toggle("on", sim.tube);
}

// ---------------------------------------------------------------------------
// Maus / Touch / Tastatur
// ---------------------------------------------------------------------------

const canvas = viewer.canvas;
let drag = null;
canvas.addEventListener("pointerdown", (e) => {
  if (sim.view === "free" || !sim.traj) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  if (sim.view === "cockpit") {
    const k = sim.head.fov / Math.max(canvas.clientWidth, 1);
    sim.head.yaw = clamp(sim.head.yaw - dx * k, -160, 160);
    sim.head.pitch = clamp(sim.head.pitch + dy * k, -70, 60);
  } else if (sim.view === "chase") {
    sim.orbit.yaw = (sim.orbit.yaw - dx * 0.3) % 360;
    sim.orbit.pitch = clamp(sim.orbit.pitch + dy * 0.25, -5, 85);
  }
});
const endDrag = () => (drag = null);
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener(
  "wheel",
  (e) => {
    if (sim.view === "free" || !sim.traj) return;
    e.preventDefault();
    const k = Math.exp(e.deltaY * 0.001);
    if (sim.view === "cockpit") {
      sim.head.fov = clamp(sim.head.fov * k, 20, 110);
      updateTube();
    } else if (sim.view === "chase") sim.orbit.range = clamp(sim.orbit.range * k, 18, 1500);
    else sim.lzFov = clamp(sim.lzFov * k, 8, 90);
  },
  { passive: false },
);
canvas.addEventListener("dblclick", () => resetLook());

function resetLook() {
  if (sim.view === "cockpit") Object.assign(sim.head, { yaw: 0, pitch: -6, fov: 75 });
  if (sim.view === "chase") Object.assign(sim.orbit, { yaw: 25, pitch: 14, range: chaseRange() });
  if (sim.view === "lz") sim.lzFov = 55;
  updateTube();
}

$("focusSel").addEventListener("change", (e) => {
  setFocus(sim.fleet?.[+e.target.value]);
  e.target.blur();
});
$("trafficList").addEventListener("click", (e) => {
  const r = e.target.closest(".tr-row");
  if (r && sim.fleet) setFocus(sim.fleet[+r.dataset.f]);
});

window.addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("input, select, textarea, dialog")) return;
  const k = e.key;
  if (k === " ") {
    e.preventDefault();
    setPlaying(!sim.playing);
  } else if (k === "1") setView("cockpit");
  else if (k === "2") setView("chase");
  else if (k === "3") setView("lz");
  else if (k === "4") setView("free");
  else if (k === "n" || k === "N") setMode(visual.mode === "nvg" ? "day" : "nvg");
  else if (k === "h" || k === "H") toggleHud();
  else if (k === "t" || k === "T") toggleTube();
  else if (k === "r" || k === "R") resetLook();
  else if (k === "f" || k === "F") toggleFullscreen();
  else if (k === "p" || k === "P") togglePanel();
  else if (k === "?") tutorial.open();
  else if (k === "s" || k === "S") takeScreenshot();
  else if (k === "v" || k === "V") toggleRecording();
  else if ((k === "g" || k === "G") && sim.traj) toggleProfile();
  else if (k === "l" || k === "L") {
    cfg.labels = !cfg.labels;
    $("labelsShow").checked = cfg.labels;
    saveCfg();
  }
  else if (k === "Tab" && sim.traj && sim.fleet?.length > 1) {
    e.preventDefault();
    cycleFocus(e.shiftKey ? -1 : 1);
  } else if (k === "+" || k === "=") setSpeed(sim.speedIdx + 1);
  else if (k === "-") setSpeed(sim.speedIdx - 1);
  else if (k === "Home") {
    sim.t = 0;
    setPlaying(true);
  } else if (sim.view === "cockpit" && k.startsWith("Arrow")) {
    e.preventDefault();
    if (k === "ArrowLeft") sim.head.yaw -= 10;
    if (k === "ArrowRight") sim.head.yaw += 10;
    if (k === "ArrowUp") sim.head.pitch += 5;
    if (k === "ArrowDown") sim.head.pitch -= 5;
  }
});

// ---------------------------------------------------------------------------
// Koordinatenwahl: 2D-Karte und eigene Position (GPS)
// ---------------------------------------------------------------------------

function tryParse(str, ref) {
  try {
    const c = geo.parseCoordinate(str, ref && geo.toMgrs(ref.lat, ref.lon));
    return { lat: c.lat, lon: c.lon };
  } catch {
    return null;
  }
}

// Im Modus „Kurs & Distanz“ wird der IP aus dem TGT abgeleitet
function deriveIpFn() {
  if (cfg.approachMode !== "course") return null;
  return (tgt) => {
    const c = readNumber("courseInput", 0);
    const crs = cfg.courseRef === "mag" ? c + geo.magneticDeclination(tgt.lat, tgt.lon) : c;
    const d = readNumber("distInput", 5) * (cfg.distUnit === "km" ? 1000 : NM);
    const p = geo.direct(tgt.lat, tgt.lon, crs + 180, d);
    return { lat: p.lat, lon: p.lon };
  };
}

/** Kartenauswahl für LZ Nr. idx (oder den IP); andere LZs werden zur Orientierung angezeigt */
async function pickOnMap(which, gps = false, idx = cfg.own) {
  if (sim.traj) exitSim();
  const m = computeMission();
  const leg = m.legs?.find((l) => l.i === idx);
  const ref = m.legs?.[0]?.tgt;
  const tgt = leg ? { lat: leg.tgt.lat, lon: leg.tgt.lon } : tryParse(cfg.lzs[idx]?.pos || "", ref);
  const ip = cfg.approachMode === "ip" ? tryParse($("ipInput").value, tgt || ref) : null;
  // Kurs & Distanz: IP hängt an der ersten LZ – für weitere LZs bleibt er fest
  const leadIdx = m.legs?.[0]?.i ?? idx;
  const deriveIp =
    cfg.approachMode !== "course" ? null : idx === leadIdx || !m.ok ? deriveIpFn() : () => ({ lat: m.ip.lat, lon: m.ip.lon });
  const others = (m.legs || [])
    .filter((l) => l.i !== idx)
    .map((l) => ({ lat: l.tgt.lat, lon: l.tgt.lon, label: `${l.i + 1} ${l.name}`, color: l.color }));
  let res;
  try {
    res = await openMapPicker({ tgt, ip, active: which, deriveIp, gps, others, tgtLabel: `LZ ${idx + 1}`, imagery: (await imagerySource()).src, wmsDown: !(await wmsProbe()).ok });
  } catch (e) {
    toast(e.message, true);
    return;
  }
  if (!res) return;
  if (res.tgt && cfg.lzs[idx]) cfg.lzs[idx].pos = geo.toMgrs(res.tgt.lat, res.tgt.lon);
  if (res.ip) {
    $("ipInput").value = geo.toMgrs(res.ip.lat, res.ip.lon);
    if (cfg.approachMode !== "ip") {
      cfg.approachMode = "ip";
      setApproachSeg("ip");
      showApproachMode("ip");
    }
  }
  saveInputs();
  refreshLzCards();
  flyToOverview(mission);
}

async function useGpsFor(which, btn, idx = cfg.own) {
  btn.disabled = true;
  try {
    const p = await getCurrentPosition();
    if (which === "tgt") cfg.lzs[idx].pos = geo.toMgrs(p.lat, p.lon);
    else $("ipInput").value = geo.toMgrs(p.lat, p.lon);
    saveInputs();
    refreshLzCards();
    if (mission.ok) flyToOverview(mission);
    toast(
      `Aktuelle Position als ${which === "tgt" ? cfg.lzs[idx].name || "LZ " + (idx + 1) : "IP"} übernommen (±${Math.round(p.accuracy)} m)`,
    );
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

function exitSim() {
  setPlaying(false);
  stopRecording();
  sim.traj = null;
  sim.lastSt = null;
  hideAllAircraft();
  labelColl.removeAll();
  osSource.entities.removeAll();
  sim.fleet = [];
  $("traffic").hidden = true;
  $("profileBox").hidden = true;
  document.body.classList.remove("sim", "tube", "view-cockpit", "view-chase", "view-lz");
  $("controls").hidden = true;
  $("telemetry").hidden = true;
  scene.screenSpaceCameraController.enableInputs = true;
  camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
  hud.clear();
  drawRoute(mission);
  if (mission && mission.ok) skyfx.setTime(mission.timeIP);
}

// ---------------------------------------------------------------------------
// Steuerelemente
// ---------------------------------------------------------------------------

function setMode(mode) {
  visual.set(mode);
  setModeSeg(mode);
  viewer.shadows = cfg.shadows && mode === "day";
  updateTube();
  styleLabels();
}
function toggleHud() {
  sim.hudOn = !sim.hudOn;
  document.body.classList.toggle("hud-on", sim.hudOn);
  $("hudBtn").classList.toggle("on", sim.hudOn);
  updateRouteVisibility();
}
function toggleTube() {
  sim.tube = !sim.tube;
  if (sim.tube && visual.mode !== "nvg") setMode("nvg");
  updateTube();
}
function toggleFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
}
/** Abstand der Außenkamera passend zur Größe des Musters */
function chaseRange() {
  return heli ? Math.max(40, Math.round(heli.def.length * 2.6)) : 70;
}
function closePanel() {
  $("panel").classList.add("closed");
  $("panelOpen").hidden = false;
}
function openPanel() {
  $("panel").classList.remove("closed");
  $("panelOpen").hidden = true;
}
function togglePanel() {
  $("panel").classList.contains("closed") ? openPanel() : closePanel();
}

// Eingaben initialisieren
normalizeOrder();
renderLzCards();
bindLzCards();
bindSeq();
$("ipInput").value = cfg.ip;
$("courseInput").value = cfg.course;
$("distInput").value = cfg.dist;
$("decel").value = cfg.decel;
$("leadIn").value = cfg.leadIn;
$("descRate").value = cfg.descRate;
$("obstacles").checked = cfg.obstacles;
$("source").value = cfg.source;
$("quality").value = cfg.quality;
$("buildings").checked = cfg.buildings;
$("shadows").checked = cfg.shadows;
$("routeShow").checked = cfg.routeShow;
$("trees").checked = cfg.trees;
$("obstShow").checked = cfg.obstShow;
$("forestHeight").value = cfg.forestHeight;
if (!cfg.apDate) cfg.apDate = todayStr();
if (!cfg.apTime) cfg.apTime = "22:00";
$("apDate").value = cfg.apDate;
$("apTime").value = cfg.apTime;
for (const id of ["apDate", "apTime"])
  $(id).addEventListener("input", () => {
    cfg[id] = $(id).value;
    saveCfg();
    onMissionInput();
  });
segInit("apTz", "apTz", (tz) => {
  // dieselbe Uhrzeit, nur in der anderen Darstellung
  const d = new Date(`${cfg.apDate}T${cfg.apTime}:00${tz === "utc" ? "" : "Z"}`);
  if (!isNaN(d)) setApproachInputs(d, tz);
  onMissionInput();
});
segInit("apRef", "apRef", onMissionInput);
function setApproachInputs(d, tz = cfg.apTz) {
  const u = tz === "utc";
  cfg.apDate = u
    ? `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
    : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  cfg.apTime = u ? `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}` : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  $("apDate").value = cfg.apDate;
  $("apTime").value = cfg.apTime;
  saveCfg();
}
$("apNow").addEventListener("click", () => {
  setApproachInputs(new Date());
  onMissionInput();
});
for (const k of ["plSequence", "plAlternate", "plDiameter", "plRemarks"]) {
  $(k).value = cfg[k];
  $(k).addEventListener("change", saveInputs);
}

function bindSlider(rangeId, numId, key) {
  const r = $(rangeId),
    n = $(numId);
  r.value = n.value = cfg[key];
  r.addEventListener("input", () => {
    n.value = r.value;
    onMissionInput();
  });
  n.addEventListener("input", () => {
    if (isFinite(parseFloat(n.value))) r.value = n.value;
    onMissionInput();
  });
}
bindSlider("agl", "aglNum", "agl");
$("aglTicks").addEventListener("click", (e) => {
  const t = e.target.closest("span[data-v]");
  if (!t) return;
  $("agl").value = $("aglNum").value = t.dataset.v;
  onMissionInput();
});
bindSlider("gs", "gsNum", "gs");

const showApproachMode = (v) => {
  $("ipBlock").hidden = v !== "ip";
  $("courseBlock").hidden = v !== "course";
  onMissionInput();
};
const setApproachSeg = segInit("approachMode", "approachMode", showApproachMode);
showApproachMode(cfg.approachMode);
segInit("courseRef", "courseRef", onMissionInput);
function applyProfileMode() {
  const lvl = cfg.profileMode === "level";
  $("aglLabel").textContent = lvl ? "Anflughöhe über LZ" : "Anflughöhe";
  $("aglUnit").textContent = lvl ? "ft über LZ" : "ft AGL";
}
segInit("profileMode", "profileMode", () => {
  applyProfileMode();
  onMissionInput();
});
applyProfileMode();
const unitSegs = ["distUnit", "distUnitGlobal"].map((id) => segInit(id, null, (v) => setDistUnit(v)));
function applyUnitLabels() {
  const u = UNIT();
  unitSegs.forEach((set) => set(cfg.distUnit));
  document.querySelectorAll(".du").forEach((e) => (e.textContent = u.lbl));
  const km = cfg.distUnit === "km";
  $("decel").max = km ? 3.7 : 2;
  $("decel").min = km ? 0.25 : 0.15;
  $("leadIn").max = km ? 9 : 5;
  $("distInput").max = km ? 150 : 80;
}
function setDistUnit(v) {
  if (v === cfg.distUnit) return applyUnitLabels();
  const old = UNIT().f;
  cfg.distUnit = v;
  const nw = UNIT().f;
  // vorhandene Werte umrechnen, damit IP/Verzögerung gleich bleiben
  for (const id of ["distInput", "decel", "leadIn"]) {
    const x = parseFloat($(id).value);
    if (isFinite(x)) $(id).value = +((x * old) / nw).toFixed(2);
  }
  applyUnitLabels();
  saveInputs();
  onMissionInput();
}
applyUnitLabels();
setViewSeg = segInit("viewSel", null, (v) => setView(v));
const setModeSeg = segInit("modeSel", null, (v) => setMode(v));
setViewSeg("cockpit");
setModeSeg("day");

[
  "ipInput",
  "courseInput",
  "distInput",
  "decel",
  "leadIn",
  "descRate",
  "obstacles",
  "forestHeight",
].forEach((id) => $(id).addEventListener("input", onMissionInput));
document.querySelectorAll(".pick").forEach((b) => b.addEventListener("click", () => pickOnMap(b.dataset.pick)));
document.querySelectorAll(".gps").forEach((b) => b.addEventListener("click", () => useGpsFor(b.dataset.gps, b)));

$("source").addEventListener("change", async (e) => {
  cfg.source = e.target.value;
  saveCfg();
  if ((cfg.source === "ion" && !keys.ion) || (cfg.source === "google" && !keys.ion && !keys.google)) {
    $("keysDlg").showModal();
    return;
  }
  if (sim.traj) exitSim();
  loading("Geodaten werden umgeschaltet", "");
  await setupData();
  loading(false);
});
$("quality").addEventListener("change", (e) => {
  cfg.quality = e.target.value;
  saveCfg();
  applyQuality();
});
$("buildings").addEventListener("change", (e) => {
  cfg.buildings = e.target.checked;
  saveCfg();
  if (data.osm) data.osm.show = cfg.buildings;
  if (data.source === "ion") {
    if (data.tileset && !cfg.buildings) {
      scene.primitives.remove(data.tileset);
      data.tileset = null;
    } else if (!data.tileset && cfg.buildings) {
      Cesium.createOsmBuildingsAsync().then((t) => (data.tileset = scene.primitives.add(t)));
    }
  }
});
$("shadows").addEventListener("change", (e) => {
  cfg.shadows = e.target.checked;
  saveCfg();
  viewer.shadows = cfg.shadows && visual.mode === "day";
});
for (const [id, key, group] of [
  ["trees", "trees", "trees"],
  ["obstShow", "obstShow", "obstacles"],
]) {
  $(id).addEventListener("change", (e) => {
    cfg[key] = e.target.checked;
    saveCfg();
    const loaded = data.obst && data.obst.groups[group].length;
    if (loaded) data.obst.setShow(group, cfg[key]);
    else if (cfg[key]) toast("Wird beim nächsten Anflugstart geladen.");
  });
}
$("routeShow").addEventListener("change", (e) => {
  cfg.routeShow = e.target.checked;
  saveCfg();
  drawRoute(mission);
  updateRouteVisibility();
});
$("labelsShow").checked = cfg.labels;
$("labelsShow").addEventListener("change", (e) => {
  cfg.labels = e.target.checked;
  saveCfg();
});
$("cockpitFrame").checked = cfg.cockpitFrame;
$("cockpitFrame").addEventListener("change", (e) => {
  cfg.cockpitFrame = e.target.checked;
  saveCfg();
  applyCockpitFrame();
});
$("trafficHead").addEventListener("click", () => $("traffic").classList.toggle("collapsed"));
for (const id of ["plLzSel", "plLzDlg"])
  $(id).addEventListener("change", async (e) => {
    cfg.plLzIdx = +e.target.value;
    saveCfg();
    $("plLzSel").value = $("plLzDlg").value = String(cfg.plLzIdx);
    if (id === "plLzDlg" && $("plateDlg").open) {
      $("plateDlg").close();
      makePlate();
    }
  });

// ---------------------------------------------------------------------------
// Planungsgebiet offline speichern
// ---------------------------------------------------------------------------

let areaAbort = null;
function renderAreaList() {
  const list = listAreas();
  const m = mission?.ok ? mission : null;
  const cover = m ? areaFor(m.legs) : null;
  $("areaList").innerHTML = list.length
    ? list
        .map((a) => {
          const km = (d, lat) => d * 111.32 * (lat == null ? 1 : Math.cos((lat * Math.PI) / 180));
          const w = km(a.bb[3] - a.bb[1], (a.bb[0] + a.bb[2]) / 2),
            h = km(a.bb[2] - a.bb[0]);
          const st = a.stat || {};
          const age = Math.round((Date.now() - a.saved) / 864e5);
          return `<div class="area-row${cover?.id === a.id ? " on" : ""}">
            <div><b>${escapeHtml(a.name || "Gebiet")}</b> · ${w.toFixed(0)} × ${h.toFixed(0)} km
            <span class="muted">· ${((st.bytes || 0) / 1048576).toFixed(0)} MB · ${age ? `vor ${age} T.` : "heute"}${a.complete ? "" : " · unvollständig"}${cover?.id === a.id ? " · aktiv für diese Planung" : ""}</span></div>
            <button class="icon-btn sm area-del" data-id="${a.id}" title="Gespeichertes Gebiet löschen">🗑</button>
          </div>`;
        })
        .join("")
    : `<span class="muted small">Noch kein Gebiet gespeichert.</span>`;
}
$("areaList").addEventListener("click", async (e) => {
  const b = e.target.closest(".area-del");
  if (!b) return;
  if (!confirm("Gespeichertes Gebiet löschen?")) return;
  await deleteArea(b.dataset.id);
  renderAreaList();
});
$("areaSave").addEventListener("click", async () => {
  saveInputs();
  const m = computeMission();
  if (!m.ok) return toast(m.error || "Eingaben prüfen", true);
  if (!window.caches) return toast("Dieser Browser kann keine Daten speichern.", true);
  // ±3 km um die Landezonen
  const bb = lzBox(m.legs, AREA_MARGIN);
  const wKm = (bb[3] - bb[1]) * 111.32 * Math.cos((bb[0] * Math.PI) / 180),
    hKm = (bb[2] - bb[0]) * 111.32;
  if (wKm * hKm > 1600) return toast(`Gebiet zu groß (${wKm.toFixed(0)} × ${hKm.toFixed(0)} km, max. ca. 40 × 40 km) – Landezonen liegen zu weit auseinander.`, true, 7000);
  const inBox = (p) => p.lat >= bb[0] && p.lat <= bb[2] && p.lon >= bb[1] && p.lon <= bb[3];
  const routes = m.legs.map((l) => [...l.path.pts, l.depEnd].filter(inBox)).filter((r) => r.length);
  const lzs = m.legs.map((l) => l.tgt);
  const est = estimateTiles(bb, routes, lzs);
  const mb = Math.max(1, Math.round(est.terrain * 0.07 + 2));
  if (
    !confirm(
      `Planungsgebiet ${wKm.toFixed(1)} × ${hKm.toFixed(1)} km um die Landezone${lzs.length > 1 ? "n" : ""} speichern?

` +
        `• OSM: Gebäude, Leitungen, Masten, Wald
• ${est.terrain} Geländekacheln
` +
        `(Google-Luftbilder werden beim Ansehen geladen, nicht vorab.)

Download ca. ${mb} MB.`,
    )
  )
    return;
  areaAbort = new AbortController();
  $("loadCancel").hidden = false;
  loading("Planungsgebiet wird gespeichert", "…");
  try {
    if (data.source !== cfg.source) await setupData();
    pauseRendering(true); // Globus ruht während des Downloads (schneller, v. a. auf schwacher Grafik)
    const name = [...new Set(m.legs.map((l) => l.name))].slice(0, 3).join(", ");
    const res = await saveArea(bb, routes, lzs, {
      name,
      imagery: false,
      signal: areaAbort.signal,
      onProgress: (t) => loading(null, t),
      onCommit: renderAreaList,
      sampleIon:
        data.source === "ion"
          ? (pts) =>
              Cesium.sampleTerrainMostDetailed(
                viewer.terrainProvider,
                pts.map((p) => Cesium.Cartographic.fromDegrees(p.lon, p.lat)),
              )
          : null,
    });
    // vorhandene Zwischenstände verwerfen, damit ab jetzt die Gebietsdaten genutzt werden
    fpCache = { key: null, list: null };
    plateObst.clear();
    const st = res.stat;
    toast(
      `Gebiet gespeichert: ${(st.bytes / 1048576).toFixed(0)} MB · ${st.buildings.toLocaleString("de-DE")} OSM-Gebäude · ${st.terrain.toLocaleString("de-DE")} Geländekacheln` +
        (st.failed ? ` · ${st.failed} Kacheln fehlgeschlagen` : ""),
      !!st.failed,
      8000,
    );
  } catch (e) {
    console.error(e);
    toast(
      e.name === "AbortError" ? "Speichern abgebrochen – bereits geladene Teile bleiben erhalten." : "Gebiet konnte nicht gespeichert werden: " + (e.message || e),
      true,
      7000,
    );
  } finally {
    areaAbort = null;
    pauseRendering(false);
    $("loadCancel").hidden = true;
    loading(false);
    renderAreaList();
  }
});
$("loadCancel").addEventListener("click", () => areaAbort?.abort());

$("startBtn").addEventListener("click", startMission);
$("plateBtn").addEventListener("click", makePlate);
// Luftbildquelle (Globus, Kartenauswahl, Plate): Google oder eigener WMS (Intranet)
function syncImageryUi() {
  const sel = $("imagery");
  sel.disabled = false;
  sel.innerHTML =
    `<option value="auto">Automatisch (Intranet-WMS, sonst Google)</option>` +
    `<option value="wms">Intranet-WMS (GIS-Portal)</option>` +
    `<option value="google">Google Satellit</option>`;
  sel.value = imageryMode();
  sel.title = "Luftbildquelle für 3D-Globus, Kartenauswahl und Approach Plate";
  for (const id of ["plMap", "plMapDlg"]) {
    const o = $(id).querySelector('option[value="aerial"]');
    if (o) o.textContent = `Luftbild automatisch${autoSrc ? ` (${autoSrc === "wms" ? "Intranet-WMS" : "Google"})` : ""}`;
  }
}
syncImageryUi();
$("imagery").addEventListener("change", (e) => {
  cfg.imagery = e.target.value;
  saveCfg();
  syncImageryUi();
  addImagery();
});
if (![...$("plMap").options].some((o) => o.value === cfg.plMap)) cfg.plMap = "aerial";
$("plMap").value = cfg.plMap;
$("plGoAround").value = cfg.plGoAround || "";
$("plGoAround").addEventListener("change", async (e) => {
  cfg.plGoAround = e.target.value;
  saveCfg();
  // offene Plate direkt aktualisieren
  if (!lastPlate || !$("plateDlg").open) return;
  lastPlate.goAround = cfg.plGoAround;
  const res = await renderPlate($("plateCanvas"), lastPlate, (t) => ($("plateStatus").textContent = t));
  if (res.cancelled) return;
  lastVector = res.vector;
  $("plateStatus").textContent = plateDiag(res);
});
$("plMap").addEventListener("change", (e) => {
  cfg.plMap = e.target.value;
  saveCfg();
});
/** Kartenhintergrund der Plate: „aerial“ = automatisch (Intranet-WMS, sonst Google), „wms“, „google“,
 *  „globe“ (Aufnahme des 3D-Globus), „topo“, „osm“ */
async function applyPlateMap(P) {
  const m = cfg.plMap;
  P.useWms = m === "wms" ? true : m === "google" ? false : (await imagerySource()).src === "wms";
  if (m === "globe") P.useWms = imageryMode() === "google" ? false : autoSrc === "wms" || imageryMode() === "wms";
  P.aerialName = P.useWms ? "Intranet-WMS" : "Google";
  P.basemap = m === "wms" || m === "google" ? "aerial" : m;
}
async function rerenderPlate(msg = "Karte wird geladen …") {
  if (!lastPlate || !$("plateDlg").open) return;
  await applyPlateMap(lastPlate);
  lastPlate.show = plShow();
  $("plateStatus").textContent = msg;
  const res = await renderPlate($("plateCanvas"), lastPlate, (t) => ($("plateStatus").textContent = t));
  if (res.cancelled) return;
  lastVector = res.vector;
  $("plateStatus").textContent = [res.tilesOk ? "" : "⚠ Kartenkacheln nicht erreichbar", plateDiag(res)]
    .filter(Boolean)
    .join(" · ");
}
$("plMapDlg").addEventListener("change", (e) => {
  cfg.plMap = $("plMap").value = e.target.value;
  saveCfg();
  rerenderPlate();
});

// Darstellung der Plate: was links (Strecke) und rechts (LZ-Detail) gezeichnet wird – Standard alles an
const PL_SHOW = [
  [
    "L",
    "Links · Strecke IP → TGT",
    [
      ["others", "Andere LZs + Anflugwege"],
      ["labels", "Namen/Callsigns anderer LZs"],
      ["os", "Overshoot headings anderer"],
      ["dist", "Distanzmarken"],
      ["obst", "Hindernisse & Leitungen"],
      ["astro", "Uhrzeit, Sonne & Mond"],
    ],
  ],
  [
    "R",
    "Rechts · LZ-Detail",
    [
      ["others", "Andere LZs (Kreise)"],
      ["syms", "Hubschrauber anderer LZs"],
      ["labels", "Namen/Callsigns anderer LZs"],
      ["os", "Overshoot headings anderer"],
      ["ownSym", "Eigenes Hubschraubersymbol"],
      ["obst", "Hindernisse"],
      ["clear", "Abstandsmaße"],
    ],
  ],
];
function plShow() {
  const o = {};
  for (const [side, , items] of PL_SHOW) {
    o[side] = {};
    for (const [k] of items) o[side][k] = cfg.plShow?.[side]?.[k] !== false;
  }
  return o;
}
function renderPlShow() {
  const sh = plShow();
  let html = PL_SHOW.map(
    ([side, title, items]) => `<fieldset><legend>${title}</legend>${items
      .map(
        ([k, lbl]) =>
          `<label class="check"><input type="checkbox" data-side="${side}" data-k="${k}"${sh[side][k] ? " checked" : ""} /> ${lbl}</label>`,
      )
      .join("")}</fieldset>`,
  ).join("");
  html += `<div class="pl-show-btns"><button type="button" class="btn ghost" data-all="1">Alles an</button><button type="button" class="btn ghost" data-all="0">Nur eigene LZ</button></div>`;
  document.querySelectorAll(".pl-show-grid").forEach((g) => (g.innerHTML = html));
}
let plShowTimer = 0;
function onPlShowChange() {
  saveCfg();
  renderPlShow();
  clearTimeout(plShowTimer);
  plShowTimer = setTimeout(() => rerenderPlate("Plate wird neu gezeichnet …"), 350);
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (!t.matches?.(".pl-show-grid input[type=checkbox]")) return;
  cfg.plShow = plShow();
  cfg.plShow[t.dataset.side][t.dataset.k] = t.checked;
  onPlShowChange();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.(".pl-show-grid [data-all]");
  if (!b) return;
  const on = b.dataset.all === "1";
  cfg.plShow = plShow();
  // „Nur eigene LZ“: alles zu anderen Luftfahrzeugen aus, eigene Inhalte bleiben
  for (const side of ["L", "R"])
    for (const k of Object.keys(cfg.plShow[side]))
      cfg.plShow[side][k] = on || !["others", "labels", "os", "syms"].includes(k);
  onPlShowChange();
});
renderPlShow();
$("plShowBtn").addEventListener("click", () => {
  const pop = $("plShowDlg");
  pop.hidden = !pop.hidden;
  $("plShowBtn").setAttribute("aria-expanded", String(!pop.hidden));
});
$("plateClose").addEventListener("click", () => $("plateDlg").close());
$("plateDlg").addEventListener("close", () => pauseRendering(false));
$("platePng").addEventListener("click", () => {
  const url = plateDataUrl();
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  a.download = `${plateName}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
});
$("platePptx").addEventListener("click", async () => {
  if (!lastVector) return;
  const b = $("platePptx");
  b.disabled = true;
  try {
    const { exportPlatePptx } = await import("./pptx.js?v=45");
    await exportPlatePptx(lastVector, plateName);
  } catch (e) {
    console.error(e);
    toast("PowerPoint-Export fehlgeschlagen: " + (e.message || e), true, 7000);
  } finally {
    b.disabled = false;
  }
});
$("platePrint").addEventListener("click", () => {
  const url = plateDataUrl();
  if (!url) return;
  const fr = document.createElement("iframe");
  fr.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  document.body.appendChild(fr);
  const d = fr.contentDocument;
  d.open();
  d.write(
    `<!doctype html><html><head><title>${plateName}</title><style>@page{size:A4 landscape;margin:6mm}html,body{margin:0}img{width:100%;display:block}</style></head><body><img src="${url}"></body></html>`,
  );
  d.close();
  fr.contentWindow.onload = () => {
    fr.contentWindow.focus();
    fr.contentWindow.print();
    setTimeout(() => fr.remove(), 60000);
  };
});
// ---------------------------------------------------------------------------
// LZ-Prüfung: Hangneigung, Platz, Hindernisse, freie Sektoren, Sicht auf die LZ
// ---------------------------------------------------------------------------

const heliNameOf = (leg) => HELI_NAMES[leg.heli] || leg.heli;
const lzOptOf = (leg) => ({ courseTrue: leg.courseTrue, depTrue: leg.depTrue, variation: leg.variation, heliName: heliNameOf(leg) });
const lzAnalysisOf = async (leg, status) =>
  analyzeLz({
    tgt: leg.tgt,
    D: Math.max(10, cfg.plDiameter || 60),
    len: HELI_LEN[leg.heli] || 27,
    courseTrue: leg.courseTrue,
    depTrue: leg.depTrue,
    obstacles: await obstacles2d(leg, status),
    sample: (pts) => sampleTerrainBest(pts).then((r) => r.ground),
  });

/** Sicht auf die LZ in Worten, mit Vergleich bei 100 ft mehr Höhe */
function sightAssess(fl) {
  const v = fl.vis;
  let text = sightText(v) + (v.by && v.from ? ` · davor verdeckt durch ${v.by}` : "");
  if (v.glimpse) text += ` · kurz sichtbar schon ab ${(v.glimpse.dist / UNIT().f).toFixed(2).replace(".", ",")} ${UNIT().lbl}`;
  if (!v.always) {
    const hi = lzVisibility({ ...fl.losArg, extra: 100 * FT });
    text += ` · 100 ft höher: ${sightText(hi)}`;
  }
  const t = v.always ? Infinity : v.from ? v.from.t : 0;
  return { level: t >= 30 ? "good" : t >= 15 ? "warn" : "bad", text };
}

let lzChkSeq = 0;
let lzChk = null; // { leg, a, opt, fl }
async function openLzCheck(i) {
  const seq = ++lzChkSeq;
  saveInputs();
  const mAll = computeMission();
  const leg = mAll.legs.find((l) => l.i === i);
  if (!leg) return toast(mAll.error || "Koordinate der LZ und IP prüfen.", true);
  const dlg = $("lzChkDlg");
  $("lzChkSel").innerHTML = mAll.legs
    .map((l) => `<option value="${l.i}">${l.i + 1} · ${escapeHtml(l.name)}${l.cs ? " · " + escapeHtml(l.cs) : ""}</option>`)
    .join("");
  $("lzChkSel").value = String(i);
  if (!dlg.open) dlg.showModal();
  $("lzChkDia").value = cfg.plDiameter;
  $("lzChkBody").classList.add("busy");
  const status = (t) => seq === lzChkSeq && ($("lzChkStatus").textContent = t);
  status("OSM-Hindernisse und Gelände werden geladen …");
  osmErrors = [];
  try {
    const a = await lzAnalysisOf(leg, status);
    if (seq !== lzChkSeq) return;
    lzChk = { leg, a, opt: lzOptOf(leg), fl: null };
    renderLzCheck();
    status("Sicht aus dem Anflug wird berechnet …");
    const [fl] = await planFlights({ ...leg, legs: [leg] }, status);
    if (seq !== lzChkSeq) return;
    lzChk.fl = fl;
    renderLzCheck();
    status(osmErrors.length ? `⚠ Nicht geladen: ${[...new Set(osmErrors)].join(", ")} – Ergebnis unvollständig` : "");
  } catch (e) {
    console.error(e);
    status("⚠ " + (e.message || e));
  } finally {
    if (seq === lzChkSeq) $("lzChkBody").classList.remove("busy");
  }
}
function renderLzCheck() {
  if (!lzChk || !$("lzChkDlg").open) return;
  const { leg, a, opt, fl } = lzChk;
  const fitCanvas = (c, h) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth;
    c.width = Math.round(w * dpr);
    c.height = Math.round((h ?? w) * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    return [g, w, h ?? w];
  };
  {
    const [g, w] = fitCanvas($("lzChkRose"));
    drawRose(g, 0, 0, w, a, opt);
  }
  const items = assessLz(a, opt);
  if (fl) items.push({ ...sightAssess(fl), title: "LZ in Sicht" });
  const ic = { good: "✓", warn: "!", bad: "✕", info: "i" };
  $("lzChkList").innerHTML = items
    .map((x) => `<li class="${x.level}"><i>${ic[x.level]}</i><div><b>${escapeHtml(x.title)}</b><span>${escapeHtml(x.text)}</span></div></li>`)
    .join("");
  $("lzChkProf").hidden = !fl;
  if (fl) {
    const [g, w, h] = fitCanvas($("lzChkProf"), 170);
    paintProfile(g, fl, { unit: UNIT(), N: fl.N, sIP: leg.leadIn, D: leg.path.length }, w, h);
  }
}
$("lzChkSel").addEventListener("change", (e) => openLzCheck(+e.target.value));
$("lzChkDia").addEventListener("change", (e) => {
  const v = parseFloat(e.target.value);
  if (!isFinite(v)) return;
  cfg.plDiameter = $("plDiameter").value = clamp(v, 10, 400);
  openLzCheck(+$("lzChkSel").value);
});
$("lzChkClose").addEventListener("click", () => $("lzChkDlg").close());
$("lzChkDlg").addEventListener("close", () => {
  lzChkSeq++;
  lzChk = null;
});
window.addEventListener("resize", renderLzCheck);

// ---------------------------------------------------------------------------
// Briefing-Paket: Übersicht, Plates und LZ-Blätter aller Anflüge als PDF
// ---------------------------------------------------------------------------

let brPages = []; // { title, jpeg, w, h, url }
let brCancel = false;
function clearBriefing() {
  brPages.forEach((p) => URL.revokeObjectURL(p.url));
  brPages = [];
  $("brPages").innerHTML = "";
}
async function makeBriefing() {
  saveInputs();
  const mAll = computeMission();
  if (!mAll.ok) return toast(mAll.error || "Eingaben prüfen", true);
  $("briefBtn").disabled = true;
  brCancel = false;
  $("loadCancel").hidden = false;
  const step = (t) => {
    if (brCancel) throw new DOMException("", "AbortError");
    loading(null, t);
  };
  const say = (t) => !brCancel && loading(null, t);
  osmErrors = [];
  clearBriefing();
  let mapFail = 0,
    ovFail = false;
  try {
    loading("Briefing-Paket wird erstellt", "Flugwege werden berechnet …");
    if (data.source !== cfg.source) await setupData();
    const { overviewPage, lzPage, toJpeg } = await import("./briefing.js?v=45");
    const flights = await planFlights(mAll, say);
    for (const f of flights)
      f.tEnd = isFinite(f.traj.times.liftoff) ? Math.min(f.traj.total, f.traj.times.liftoff + AC_LINGER) : f.traj.total;
    // Reihenfolge am IP; Uhrzeiten aus den berechneten Flugbahnen
    const order = ipOrder(mAll).map((l) => flights.find((f) => f.leg === l));
    const own = flights.find((f) => f.leg.i === mAll.ownIdx);
    const clock0 = approachRefDate().getTime() - (cfg.apRef === "lz" ? own.traj.times.landed : own.traj.times.ip) * 1000;
    const clk = (t) => fmtClock(new Date(clock0 + t * 1000), cfg.apTz, true);
    const lz = new Map();
    for (const f of order) {
      step(`LZ-Prüfung ${f.leg.name} …`);
      lz.set(
        f,
        await lzAnalysisOf(f.leg, say).catch((e) => {
          console.warn("LZ-Prüfung", e);
          return null;
        }),
      );
    }
    const title = (cfg.missionName || "").trim() || "Anflugplanung";
    const d0 = new Date(clock0 + own.traj.times.landed * 1000);
    const dateTxt = cfg.apTz === "utc" ? d0.toISOString().slice(0, 10) : `${d0.getFullYear()}-${pad2(d0.getMonth() + 1)}-${pad2(d0.getDate())}`;
    const foot = "IP2TGT – Trainings- und Visualisierungswerkzeug, nicht für reale Einsatzplanung · Hindernisse: © OpenStreetMap (unvollständig, Höhen teils geschätzt)";
    const add = async (name, c) => {
      const p = await toJpeg(c);
      brPages.push({ title: name, jpeg: p.jpeg, w: p.w, h: p.h, url: URL.createObjectURL(p.blob) });
    };

    // ---- Seite 1: Übersicht ----
    const worst = (a) => (!a ? null : ["bad", "warn", "good"].find((l) => [a.slope.level, a.size.level, a.approach.level, a.departure.level].includes(l)));
    const notes = [];
    for (const f of order) {
      const a = lz.get(f);
      const who = f.leg.cs || f.leg.name;
      if (!a) notes.push({ level: "warn", text: `${who}: LZ-Prüfung nicht verfügbar (Geländedaten)` });
      else
        for (const it of assessLz(a, lzOptOf(f.leg)))
          if (it.level === "bad" || it.level === "warn") notes.push({ level: it.level, text: `${who}: ${it.title}${it.title === "Nächstes Hindernis" ? ` ${it.text}` : ""}` });
      const s = sightAssess(f);
      if (s.level !== "good") notes.push({ level: s.level, text: `${who}: LZ in Sicht ${sightText(f.vis)}` });
    }
    let sepMin = null;
    order.forEach((a, i) =>
      order.slice(i + 1).forEach((b) => {
        const x = separation(a, b);
        if (!sepMin || x.min < sepMin.min) sepMin = { ...x, a, b };
      }),
    );
    if (sepMin && isFinite(sepMin.min))
      notes.unshift({
        level: sepMin.min < SEP_RED ? "bad" : sepMin.min < SEP_AMBER ? "warn" : "good",
        text: `Geringster Abstand: ${fmtDist(sepMin.min)} zwischen ${sepMin.a.leg.cs || sepMin.a.leg.name} und ${sepMin.b.leg.cs || sepMin.b.leg.name} um ${clk(sepMin.tMin)}`,
      });
    if (osmErrors.length) notes.unshift({ level: "bad", text: `Nicht geladen: ${[...new Set(osmErrors)].join(", ")} – Hindernisangaben unvollständig` });
    notes.sort((x, y) => ["bad", "warn", "good"].indexOf(x.level) - ["bad", "warn", "good"].indexOf(y.level));
    if (cfg.plRemarks) notes.push({ level: "info", text: `Remarks: ${cfg.plRemarks}` });
    for (const l of plateAstro(mAll).slice(1)) notes.push({ level: l.startsWith("!") ? "warn" : "info", text: l.replace(/^!/, "") });
    step("Übersicht: Luftbild wird geladen …");
    pauseRendering(true);
    // Luftbildquelle wie bei der Plate (auch wenn dort Topo oder OSM gewählt ist)
    const ovMap = {};
    plateSources(ovMap);
    await applyPlateMap(ovMap);
    await add(
      "Übersicht",
      await overviewPage({
        title: `BRIEFING · ${title}`,
        sub: `${dateTxt} · Zeiten ${cfg.apTz === "utc" ? "UTC (Z)" : "Ortszeit"}`,
        foot,
        meta: [
          ["IP", geo.toMgrs(mAll.ip.lat, mAll.ip.lon)],
          ["Landung eigene", clk(own.traj.times.landed)],
          ["Anflughöhe", `${Math.round(mAll.agl / FT)} ft ${cfg.profileMode === "level" ? "über LZ" : "AGL"}`],
          ["Ground Speed", `${Math.round(mAll.gs / KT)} kt`],
          ["Alternate LZ", cfg.plAlternate || "—"],
        ],
        cols: [["#", 3], ["Callsign", 10], ["Muster", 7], ["LZ", 11], ["Grid", 16], ["Kurs", 6], ["Distanz", 8], ["IP", 9], ["LZ", 9], ["Ground", 7], ["Abflug", 9], ["OS HDG", 6], ["LZ-Prüfung", 10], ["Sicht ab", 9]],
        rows: order.map((f, k) => {
          const l = f.leg,
            t = f.traj.times,
            w = worst(lz.get(f));
          return [
            String(k + 1),
            l.cs || "—",
            heliNameOf(l),
            l.name,
            geo.toMgrs(l.tgt.lat, l.tgt.lon),
            `${geo.fmtCourse(l.courseMag)}°`,
            `${(l.dist / UNIT().f).toFixed(2).replace(".", ",")} ${UNIT().lbl}`,
            clk(t.ip),
            clk(t.landed),
            `${l.hoverStay ? "HOV " : ""}${Math.round(l.ground)} s`,
            isFinite(t.liftoff) ? clk(t.liftoff) : "—",
            `${geo.fmtCourse(l.depMag)}°`,
            w ? { level: w, text: { good: "frei", warn: "prüfen", bad: "kritisch" }[w] } : "—",
            f.vis.always ? "IP" : f.vis.from ? `${(f.vis.from.dist / UNIT().f).toFixed(2).replace(".", ",")} ${UNIT().lbl}` : "—",
          ];
        }),
        rowColors: order.map((f) => f.leg.color),
        sketch: {
          ip: mAll.ip,
          legs: order.map((f) => ({
            lat: f.leg.tgt.lat,
            lon: f.leg.tgt.lon,
            color: f.leg.color,
            label: `${f.leg.cs ? f.leg.cs + " · " : ""}${f.leg.name}`,
            dep: f.leg.depTrue,
          })),
          map: async (ctx, rect, center, mpp) => {
            const r = await drawAerial(ctx, rect, center, mpp, ovMap);
            if (!r.ok) ovFail = true;
            return r;
          },
          credit: () => `Luftbild: ${ovMap.aerialName}`,
        },
        notes,
      }),
    );

    // ---- je Anflug: Plate und LZ-Blatt ----
    const cv = document.createElement("canvas");
    for (const [k, f] of order.entries()) {
      const l = f.leg;
      const who = l.cs || l.name;
      step(`Approach Plate ${who} (${k + 1}/${order.length}) …`);
      const P = await plateData(mAll, l, say);
      plateSources(P);
      await applyPlateMap(P);
      const res = await renderPlate(cv, P, (t) => say(`${who} (${k + 1}/${order.length}): ${t}`));
      if (res.cancelled) throw new Error("Approach Plate wurde unterbrochen");
      if (!res.tilesOk) mapFail++;
      await add(`Plate ${who}`, cv);
      step(`LZ-Blatt ${who} …`);
      await add(
        `LZ-Blatt ${who}`,
        lzPage({
          title: `${l.name}${l.cs ? " · " + l.cs : ""} · ${heliNameOf(l)}`,
          sub: `${geo.toMgrs(l.tgt.lat, l.tgt.lon)} · Kurs ${geo.fmtCourse(l.courseMag)}°M`,
          foot,
          flight: f,
          profOpt: { unit: UNIT(), N: f.N, sIP: l.leadIn, D: l.path.length },
          lz: lz.get(f),
          lzOpt: lzOptOf(l),
          sight: sightAssess(f),
        }),
      );
    }
    loading(false);
    $("brPages").innerHTML = brPages
      .map(
        (p, i) =>
          `<label class="br-page"><img src="${p.url}" alt="${escapeHtml(p.title)}" /><span><input type="checkbox" data-i="${i}" checked /> ${i + 1} · ${escapeHtml(p.title)}</span></label>`,
      )
      .join("");
    $("brStatus").textContent = [
      osmErrors.length ? `⚠ Nicht geladen: ${[...new Set(osmErrors)].join(", ")}` : "",
      ovFail ? "⚠ Luftbild der Übersicht nicht erreichbar" : "",
      mapFail ? `⚠ Kartenkacheln bei ${mapFail} Plate(s) nicht erreichbar` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    syncBriefing();
    $("briefDlg").showModal();
  } catch (e) {
    loading(false);
    clearBriefing();
    if (e?.name === "AbortError") toast("Briefing-Paket abgebrochen.");
    else {
      console.error(e);
      toast("Briefing-Paket konnte nicht erstellt werden: " + (e.message || e), true, 8000);
    }
  } finally {
    if (!$("plateDlg").open) pauseRendering(false);
    $("loadCancel").hidden = true;
    $("briefBtn").disabled = false;
  }
}
function syncBriefing() {
  const n = document.querySelectorAll("#brPages input:checked").length;
  $("brPdf").disabled = !n;
  $("brPdf").textContent = `⬇ PDF (${n} Seite${n === 1 ? "" : "n"})`;
}
$("brPages").addEventListener("change", syncBriefing);
$("briefBtn").addEventListener("click", makeBriefing);
$("loadCancel").addEventListener("click", () => (brCancel = true));
$("brClose").addEventListener("click", () => $("briefDlg").close());
$("briefDlg").addEventListener("close", clearBriefing);
$("brPdf").addEventListener("click", async () => {
  const sel = [...document.querySelectorAll("#brPages input:checked")].map((c) => brPages[+c.dataset.i]);
  if (!sel.length) return;
  const { makePdf } = await import("./pdf.js?v=45");
  const name = (cfg.missionName || "").trim() || "Anflugplanung";
  saveBlob(makePdf(sel, `Briefing ${name}`), `Briefing_${fileName(name)}.pdf`);
});

const UML = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
const fileName = (s) => s.replace(/[äöüÄÖÜß]/g, (c) => UML[c]).replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "Mission";
function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------------------------------------------------------------------------
// Missionen speichern, laden, als Datei weitergeben (nur lokal, kein Server)
// ---------------------------------------------------------------------------

const missionData = () => {
  saveInputs();
  return sanitize(cfg);
};
/** entspricht die aktuelle Planung einer gespeicherten Mission? */
const isSaved = () => {
  try {
    const cur = JSON.stringify(missionData());
    return listMissions().some((x) => JSON.stringify(x.data) === cur);
  } catch {
    return true; // nichts Sinnvolles eingegeben
  }
};
function renderMissions() {
  const list = listMissions();
  $("misCount").textContent = list.length || "";
  $("misExportAll").hidden = list.length < 2;
  if (document.activeElement !== $("misName")) $("misName").value = cfg.missionName || "";
  $("misList").innerHTML = list.length
    ? list
        .map((m) => {
          const d = new Date(m.saved);
          const n = m.data.lzs?.length || 0;
          return `<div class="mis-row${m.name === cfg.missionName ? " on" : ""}" data-id="${escapeHtml(m.id)}">
            <button type="button" class="mis-load" title="Diese Mission laden"><b>${escapeHtml(m.name)}</b><span>${n} LZ${n === 1 ? "" : "s"} · ${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}</span></button>
            <button type="button" class="icon-btn sm mis-exp" title="Als Datei speichern" aria-label="Als Datei speichern">⬇</button>
            <button type="button" class="icon-btn sm mis-del" title="Löschen" aria-label="Mission löschen">🗑</button>
          </div>`;
        })
        .join("")
    : `<span class="muted small">Noch keine Mission gespeichert.</span>`;
}
function applyMission(m) {
  const d = sanitize(m.data);
  // fehlende Felder (ältere Dateien) mit Standardwerten statt mit der bisherigen Planung füllen
  const base = {};
  for (const k of ["approachMode", "course", "courseRef", "dist", "distUnit", "agl", "gs", "decel", "leadIn", "descRate", "obstacles", "forestHeight", "profileMode", "ipSpacing", "plSequence", "plAlternate", "plDiameter", "plRemarks", "plGoAround", "apTz", "apRef"])
    base[k] = DEFAULTS[k];
  Object.assign(cfg, base, { ip: "" }, d, { missionName: m.name });
  cfg.lzs = cfg.lzs.map((l) => newLz(l));
  // ein alter Missions-Link in der Adresszeile würde beim Neuladen sonst wieder Vorrang haben
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  const val = { ipInput: "ip", courseInput: "course", distInput: "dist", decel: "decel", leadIn: "leadIn", descRate: "descRate", forestHeight: "forestHeight", agl: "agl", aglNum: "agl", gs: "gs", gsNum: "gs", apDate: "apDate", apTime: "apTime", plSequence: "plSequence", plAlternate: "plAlternate", plDiameter: "plDiameter", plRemarks: "plRemarks", plGoAround: "plGoAround", ipSpacing: "ipSpacing" };
  applyUnitLabels();
  for (const [id, k] of Object.entries(val)) $(id).value = cfg[k];
  $("obstacles").checked = cfg.obstacles;
  for (const k of ["approachMode", "courseRef", "profileMode", "apTz", "apRef"]) segSet[k](cfg[k]);
  $("ipBlock").hidden = cfg.approachMode !== "ip";
  $("courseBlock").hidden = cfg.approachMode !== "course";
  applyProfileMode();
  renderPlShow();
  refreshLzCards();
  saveCfg();
  renderMissions();
  renderAreaList();
  if (mission?.ok) flyToOverview(mission);
}
$("misSave").addEventListener("click", () => {
  const name = $("misName").value.trim();
  if (!name) {
    $("misName").focus();
    return toast("Bitte einen Namen für die Mission eingeben.", true);
  }
  const old = listMissions().find((m) => m.name === name);
  if (old && name !== cfg.missionName && !confirm(`„${name}“ ist schon vorhanden. Überschreiben?`)) return;
  try {
    saveMission(name, missionData());
    cfg.missionName = name;
    saveCfg();
    renderMissions();
    toast(`Mission „${name}“ gespeichert (nur in diesem Browser).`);
  } catch (e) {
    toast("Mission nicht gespeichert: " + (e.message || e), true, 7000);
  }
});
$("misName").addEventListener("keydown", (e) => e.key === "Enter" && $("misSave").click());
$("misList").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const m = listMissions().find((x) => x.id === b.closest(".mis-row").dataset.id);
  if (!m) return renderMissions();
  if (b.classList.contains("mis-exp")) return saveBlob(new Blob([exportText([m])], { type: "application/json" }), `IP2TGT_${fileName(m.name)}.json`);
  if (b.classList.contains("mis-del")) {
    if (!confirm(`Mission „${m.name}“ löschen?`)) return;
    try {
      deleteMission(m.id);
    } catch (err) {
      toast(err.message, true);
    }
    return renderMissions();
  }
  if (!isSaved() && !confirm(`Die aktuelle Planung ist nicht gespeichert und wird durch „${m.name}“ ersetzt. Fortfahren?`)) return;
  applyMission(m);
  toast(`Mission „${m.name}“ geladen.`);
});
$("misExportAll").addEventListener("click", () =>
  saveBlob(new Blob([exportText(listMissions())], { type: "application/json" }), `IP2TGT_Missionen_${todayStr()}.json`),
);
$("misImport").addEventListener("click", () => $("misFile").click());
$("misFile").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  for (const f of files) {
    try {
      if (f.size > 2e6) throw new Error("Datei zu groß");
      const added = importText(await f.text());
      toast(`${added.length === 1 ? `Mission „${added[0].name}“` : `${added.length} Missionen`} importiert – zum Laden in der Liste antippen.`, false, 6000);
    } catch (err) {
      toast(`„${f.name}“ nicht importiert: ${err.message || err}`, true, 7000);
    }
  }
  renderMissions();
});
renderMissions();

$("previewBtn").addEventListener("click", () => {
  mission = computeMission();
  if (!mission.ok) return toast(mission.error, true);
  if (sim.traj) exitSim();
  drawRoute(mission);
  flyToOverview(mission);
});
$("shareBtn").addEventListener("click", async () => {
  saveInputs();
  const p = new URLSearchParams();
  if (cfg.lzs.length === 1) {
    p.set("tgt", cfg.lzs[0].pos);
    p.set("heli", cfg.lzs[0].heli);
  } else {
    p.set(
      "lzs",
      JSON.stringify(
        cfg.lzs.map((l) => ({ n: l.name, p: l.pos, h: l.heli, c: l.cs, t: l.ipT, q: l.seq, s: l.gap, g: l.ground, d: l.dep, v: l.hover ? +l.hoverFt || 10 : 0 })),
      ),
    );
    p.set("own", cfg.own);
    p.set("sp", cfg.ipSpacing);
  }
  if (cfg.approachMode === "ip") p.set("ip", cfg.ip);
  else {
    p.set("crs", cfg.course);
    p.set("ref", cfg.courseRef);
    p.set("dist", cfg.dist);
    p.set("unit", cfg.distUnit);
  }
  p.set("alt", cfg.agl);
  p.set("gs", cfg.gs);
  p.set("date", cfg.apDate);
  p.set("time", cfg.apTime);
  p.set("tz", cfg.apTz);
  p.set("tref", cfg.apRef);
  const url = `${location.origin}${location.pathname}#${p.toString()}`;
  history.replaceState(null, "", url);
  try {
    await navigator.clipboard.writeText(url);
    toast("Missions-Link in die Zwischenablage kopiert.");
  } catch {
    toast("Link in der Adresszeile aktualisiert.");
  }
});
$("keysBtn").addEventListener("click", () => {
  $("ionToken").value = userIonToken;
  $("googleKey").value = keys.google;
  const w = store.get("wms", {});
  $("wmsUrl").value = w.url || "";
  $("wmsLayer").value = w.layer || "";
  $("wmsUrl").placeholder = DEFAULT_WMS.url;
  $("wmsLayer").placeholder = DEFAULT_WMS.layer;
  $("keysDlg").showModal();
});
$("keysSave").addEventListener("click", () => {
  store.set("ionToken", $("ionToken").value.trim());
  store.set("googleKey", $("googleKey").value.trim());
  const wUrl = $("wmsUrl").value.trim();
  const wPrev = store.get("wms", {}).url || "";
  store.set("wms", { url: wUrl, layer: $("wmsLayer").value.trim() || "0" });
  // neu eingetragener WMS wird gleich als Luftbildquelle gewählt (leer = voreingestellter Dienst)
  if (wUrl && wUrl !== wPrev) cfg.imagery = "wms";
  saveCfg();
  setTimeout(() => location.reload(), 50);
});

$("playBtn").addEventListener("click", () => setPlaying(!sim.playing));
$("restartBtn").addEventListener("click", () => {
  sim.t = 0;
  setPlaying(true);
});
$("slowerBtn").addEventListener("click", () => setSpeed(sim.speedIdx - 1));
$("fasterBtn").addEventListener("click", () => setSpeed(sim.speedIdx + 1));
$("timeline").addEventListener("input", (e) => {
  if (!sim.traj) return;
  sim.t = (parseFloat(e.target.value) / 1000) * sim.total;
  sim.prevAlt = null;
});
$("hudBtn").addEventListener("click", toggleHud);
$("tubeBtn").addEventListener("click", toggleTube);
$("fsBtn").addEventListener("click", toggleFullscreen);
$("shotBtn").addEventListener("click", takeScreenshot);
const tutorial = initTutorial();
$("tutBtn").addEventListener("click", () => tutorial.open());
$("tutBtn2").addEventListener("click", () => tutorial.open());
const changelog = initChangelog();
$("verBtn").addEventListener("click", () => changelog.open());
$("clBtn").addEventListener("click", () => changelog.open());

// ---------------------------------------------------------------------------
// Installierbare Web-App (PWA)
// ---------------------------------------------------------------------------

// Updates: Service Worker immer frisch prüfen, neue Version sofort übernehmen
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker
    .register("sw.js", { updateViaCache: "none" })
    .then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    })
    .catch((e) => console.warn("Service Worker:", e));
  // Neuer Service Worker aktiv: nur neu laden, wenn am Server wirklich eine neuere Version liegt
  // (die Seite selbst ist dank network-first meist schon aktuell)
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) checkVersion();
  });
}
// Neu geladen wird nur einmal pro Version (kein Endlos-Reload) und nicht mitten im Anflug
function reloadForUpdate(version = "sw") {
  const key = "ip2tgt.reloadedFor";
  if (document.getElementById("clDlg").open || document.getElementById("tutDlg").open || sim.traj || capture.recording) {
    toast("Neue Version verfügbar – wird beim nächsten Neuladen der Seite aktiv.", false, 8000);
    return false;
  }
  try {
    if (sessionStorage.getItem(key) === String(version)) return false;
    sessionStorage.setItem(key, String(version));
  } catch {
    /* blockiert */
  }
  location.reload();
  return true;
}
// Veröffentlichte Version am Server abfragen (am Browser-Cache vorbei)
async function checkVersion() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return;
    const { version } = await r.json();
    if (version > APP_VERSION) return reloadForUpdate(version);
  } catch {
    /* offline */
  }
}
const versionChecked = checkVersion();
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && checkVersion());
let installEvt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvt = e;
  $("installBtn").hidden = false;
});
window.addEventListener("appinstalled", () => {
  installEvt = null;
  $("installBtn").hidden = true;
  toast("IP2TGT wurde als App installiert.");
});
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $("installBtn").hidden = false;
$("installBtn").addEventListener("click", async () => {
  if (installEvt) {
    installEvt.prompt();
    await installEvt.userChoice.catch(() => {});
    installEvt = null;
    $("installBtn").hidden = true;
  } else toast("Zum Installieren: Teilen-Symbol → „Zum Home-Bildschirm“.", false, 7000);
});
$("recBtn").addEventListener("click", toggleRecording);
$("panelClose").addEventListener("click", closePanel);
$("panelOpen").addEventListener("click", openPanel);
window.addEventListener("resize", updateTube);

document.body.classList.add("hud-on");
setSpeed(2);
setMode("day");

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

(async function init() {
  loading("IP2TGT wird gestartet", "Geodaten werden initialisiert …");
  await setupData();
  loading(false);
  mission = computeMission();
  drawRoute(mission);
  renderAreaList();
  if (mission.ok) flyToOverview(mission, 0);
  else camera.setView({ destination: Cesium.Cartesian3.fromDegrees(10.4, 51.1, 1200000) });
  // Modelle im Hintergrund vorbereiten
  ensureHeli(cfg.lzs[cfg.own]?.heli || "CH53").catch((e) => console.error(e));
  // Neuigkeiten erst, wenn alles geladen ist und kein Update-Neuladen ansteht
  const reloading = await Promise.race([versionChecked, new Promise((r) => setTimeout(r, 4000))]);
  if (!reloading) setTimeout(() => changelog.showNews(), 600);
})();

// Für Tests/Debugging
window.ip2tgt = { viewer, sim, cfg, data, startMission, setView, setMode, geo, skyfx, computeMission, refreshLzCards, makePlate };
