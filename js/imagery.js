// Gemeinsame Luftbild-Helfer für Plate und Kartenauswahl:
// Google, eigener WMS (Intranet), Bing Maps Aerial über Cesium ion, Erkennung leerer Ersatzkacheln (z. B. von Proxys).

const Cesium = window.Cesium;

let bingProv = null;
const withTimeout = (p, ms, msg) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
let bingDown = 0; // Zeitpunkt, bis zu dem Bing als nicht erreichbar gilt

/** Bing-Luftbildkachel (Web Mercator x/y/z) als Canvas oder null */
export async function bingTile(x, y, z, onErr = () => {}) {
  if (Date.now() < bingDown) return null;
  let p;
  try {
    if (!bingProv)
      bingProv = withTimeout(Cesium.IonImageryProvider.fromAssetId(2), 8000, "Cesium ion nicht erreichbar");
    p = await bingProv;
  } catch (e) {
    // ion nicht erreichbar: 60 s nicht erneut versuchen (sonst hunderte Wartezeiten)
    bingProv = null;
    bingDown = Date.now() + 60000;
    onErr(e?.message || String(e));
    return null;
  }
  try {
    const im = await withTimeout(Promise.resolve(p.requestImage(x, y, z)), 15000, "Zeitüberschreitung");
    return im ? toCanvas(im) : null;
  } catch (e) {
    onErr(e?.message || String(e));
    return null;
  }
}

/** Cesium liefert ImageBitmaps für WebGL vertikal gespiegelt (flipY) -> als Canvas zurückspiegeln */
export function toCanvas(im) {
  if (typeof ImageBitmap !== "undefined" && im instanceof ImageBitmap) {
    const c = document.createElement("canvas");
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext("2d");
    g.translate(0, c.height);
    g.scale(1, -1);
    g.drawImage(im, 0, 0);
    return c;
  }
  return im;
}

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/";

/** Esri-Luftbildkachel per fetch (wie der 3D-Globus) als ImageBitmap oder null */
export async function esriTile(x, y, z) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(`${ESRI}${z}/${y}/${x}`, { mode: "cors", signal: ctl.signal });
    if (!r.ok) return null;
    const b = await r.blob();
    const im = b.size ? await createImageBitmap(b) : null;
    return im && !isBlankImage(im) ? im : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const probe = document.createElement("canvas");
probe.width = probe.height = 16;
const pctx = probe.getContext("2d", { willReadFrequently: true });

/** true, wenn die Kachel praktisch einfarbig ist (Sperr-/Platzhalterbild statt Luftbild) */
export function isBlankImage(im) {
  try {
    pctx.clearRect(0, 0, 16, 16);
    pctx.drawImage(im, 0, 0, 16, 16);
    const d = pctx.getImageData(0, 0, 16, 16).data;
    let s = 0,
      s2 = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      s += l;
      s2 += l * l;
    }
    return s2 / n - (s / n) ** 2 < 4;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Google Maps 2D-Luftbild (eigener Google-Key oder über Cesium ion)
// ---------------------------------------------------------------------------

const GOOGLE_ION_ASSET = 3830184; // „Google Maps 2D“ in Cesium ion
let googleKey = "";
let googleProv = null;
let googleDown = 0;

/** Schlüssel aus den Einstellungen übernehmen (Google-API-Key optional) */
export function setImageryKeys(k = {}) {
  if ((k.google || "") !== googleKey) {
    googleKey = k.google || "";
    googleProv = null;
    googleDown = 0;
  }
}

function googleProvider() {
  if (!googleProv) {
    const opts = { mapType: "satellite", language: "de", region: "DE" };
    const G = Cesium.Google2DImageryProvider;
    const p = !G
      ? Promise.reject(new Error("Google 2D wird von dieser Cesium-Version nicht unterstützt"))
      : googleKey
        ? G.fromUrl({ ...opts, key: googleKey })
        : G.fromIonAssetId({ ...opts, assetId: GOOGLE_ION_ASSET });
    googleProv = withTimeout(p, 10000, "Google-Luftbild nicht erreichbar");
  }
  return googleProv;
}

/** Google-Luftbild-Provider für den 3D-Globus (Promise); bei Fehler neuer Versuch beim nächsten Aufruf */
export function googleImageryProvider() {
  return googleProvider().catch((e) => {
    googleProv = null;
    throw e;
  });
}

/** Google-Luftbildkachel (Web Mercator x/y/z) als Canvas oder null */
export async function googleTile(x, y, z, onErr = () => {}) {
  if (Date.now() < googleDown) return null;
  let p;
  try {
    p = await googleProvider();
  } catch (e) {
    googleProv = null;
    googleDown = Date.now() + 60000;
    onErr(e?.message || String(e));
    return null;
  }
  try {
    const im = await withTimeout(Promise.resolve(p.requestImage(x, y, z)), 15000, "Zeitüberschreitung");
    if (!im) return null;
    const c = toCanvas(im);
    return isBlankImage(c) ? null : c;
  } catch (e) {
    onErr(e?.message || String(e));
    return null;
  }
}

/** Letzte Rückfallebene für die Anzeige: Esri-Kachel als normales Bild (ohne CORS; nur zum Anzeigen,
 *  nicht für den Export geeignet). Hilft, wenn ein Proxy/Browser die CORS-Abfrage blockiert. */
export function esriImgTile(x, y, z) {
  return new Promise((resolve) => {
    const im = new Image();
    const t = setTimeout(() => resolve(null), 15000);
    im.onload = () => {
      clearTimeout(t);
      resolve(im.naturalWidth ? im : null);
    };
    im.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    im.src = `${ESRI}${z}/${y}/${x}`;
  });
}

// ---------------------------------------------------------------------------
// Eigener WMS-Luftbilddienst (z. B. GIS-Portal im Intranet). Adresse und Layer werden nur
// lokal im Browser gespeichert (nicht im Repository, nicht im Missions-Link).
// Abfrage als WMS 1.3.0 GetMap in Web Mercator (EPSG:3857), 256×256-Kacheln.
// ---------------------------------------------------------------------------

// Voreingestellter Dienst: Luftbilder Deutschland aus dem GIS-Portal (nur im Intranet erreichbar)
export const DEFAULT_WMS = {
  url: "https://gisportal.geoinfo.svc/basemaps/services/Deutschland/DEU_Luftbilddaten/MapServer/WMSServer",
  layer: "0",
};
let wms = { ...DEFAULT_WMS, format: "image/jpeg" };
let wmsStat = { ok: 0, fail: 0 };
let wmsProbeP = null;

/** Einstellungen übernehmen: { url, layer, format } (leer = voreingestellter Dienst) */
export function setWms(o = {}) {
  const url = (o.url || "").trim();
  wms = {
    url: url || DEFAULT_WMS.url,
    layer: (o.layer || "").trim() || (url ? "0" : DEFAULT_WMS.layer),
    format: (o.format || "").trim() || "image/jpeg",
  };
  wmsStat = { ok: 0, fail: 0 };
  wmsProbeP = null;
}

/** Erreichbarkeit (inkl. CORS) einmalig prüfen: Übersichtskachel über Deutschland.
 *  Liefert { ok, why }; das Ergebnis wird zwischengespeichert. */
export function wmsProbe() {
  if (!wmsProbeP) {
    let why = "";
    wmsProbeP = wmsTile(33, 21, 6, (m) => (why = m)).then((im) => ({ ok: !!im, why }));
  }
  return wmsProbeP;
}
export const wmsConfigured = () => /^https?:\/\//i.test(wms.url);
export const wmsStats = () => ({ ...wmsStat });

const MERC = 20037508.342789244;
function wmsUrl(x, y, z, size = 256) {
  const n = 2 ** z,
    w = (2 * MERC) / n;
  const minx = -MERC + x * w,
    maxx = minx + w;
  const maxy = MERC - y * w,
    miny = maxy - w;
  const base = wms.url.replace(/[?&]+$/, "");
  const sep = base.includes("?") ? "&" : "?";
  const p = new URLSearchParams({
    service: "WMS",
    version: "1.3.0",
    request: "GetMap",
    layers: wms.layer,
    styles: "",
    crs: "EPSG:3857",
    bbox: [minx, miny, maxx, maxy].map((v) => v.toFixed(3)).join(","),
    width: size,
    height: size,
    format: wms.format,
  });
  return base + sep + p.toString();
}

/** WMS-Kachel per fetch (CORS nötig; geeignet für Canvas-Export) als ImageBitmap oder null */
export async function wmsTile(x, y, z, onErr = () => {}) {
  if (!wmsConfigured()) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(wmsUrl(x, y, z), { mode: "cors", signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const type = r.headers.get("content-type") || "";
    if (/xml|text/i.test(type)) throw new Error("Dienst meldet Fehler (Layer/Parameter prüfen)");
    const b = await r.blob();
    const im = b.size ? await createImageBitmap(b) : null;
    if (!im) throw new Error("leere Antwort");
    wmsStat.ok++;
    return im;
  } catch (e) {
    wmsStat.fail++;
    onErr(e?.name === "AbortError" ? "Zeitüberschreitung" : e?.message === "Failed to fetch" ? "keine Verbindung – Intranet/VPN? CORS?" : e?.message || String(e));
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Rückfall nur zum Anzeigen (Kartenauswahl): normales Bild ohne CORS */
export function wmsImgTile(x, y, z) {
  if (!wmsConfigured()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const im = new Image();
    const t = setTimeout(() => resolve(null), 15000);
    im.onload = () => {
      clearTimeout(t);
      resolve(im.naturalWidth ? im : null);
    };
    im.onerror = () => {
      clearTimeout(t);
      resolve(null);
    };
    im.src = wmsUrl(x, y, z);
  });
}

/** Cesium-Provider für den 3D-Globus */
export function wmsImageryProvider() {
  if (!wmsConfigured()) throw new Error("Keine WMS-Adresse eingetragen");
  return new Cesium.WebMapServiceImageryProvider({
    url: wms.url.replace(/[?&]+$/, ""),
    layers: wms.layer,
    tilingScheme: new Cesium.WebMercatorTilingScheme(),
    crs: "EPSG:3857",
    parameters: { service: "WMS", version: "1.3.0", format: wms.format, styles: "", transparent: false },
    tileWidth: 256,
    tileHeight: 256,
    maximumLevel: 20,
    credit: "Luftbild: Intranet-WMS",
  });
}
