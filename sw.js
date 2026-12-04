// Service Worker: macht IP2TGT als Web-App installierbar und spart Datenvolumen.
// - Eigene Dateien: immer beim Server nachgefragt ("network first", HTTP-Cache wird umgangen), damit
//   Updates sofort ankommen; der Zwischenspeicher dient nur als Notfall ohne Netz.
// - Luftbild-, Gelände- und 3D-Kacheln: "cache first" – einmal geladen, kommen sie aus dem Speicher
//   (laufender Zwischenspeicher, begrenzt) bzw. aus einem gespeicherten Planungsgebiet (dauerhaft).
// - Bibliotheken (Cesium, Leaflet, Schriften): versionierte URLs, "cache first".
const CACHE = "ip2tgt-v35";
const TILE_CACHE = "ip2tgt-tiles-v1";
const LIB_CACHE = "ip2tgt-lib-v1";
const TILE_MAX = 25000; // Einträge im laufenden Kachelspeicher (älteste fliegen raus)

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(["./", "./index.html", "./manifest.webmanifest"].map((u) => new Request(u, { cache: "reload" })))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  // nur alte App-Versionen löschen – Kacheln, OSM-Daten und gespeicherte Gebiete bleiben erhalten
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => /^ip2tgt-v\d+$/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isTile(u) {
  const h = u.hostname;
  return (
    h === "server.arcgisonline.com" ||
    h === "services.arcgisonline.com" ||
    (h === "s3.amazonaws.com" && u.pathname.startsWith("/elevation-tiles-prod/")) ||
    h.endsWith("tile.opentopomap.org") ||
    h === "tile.openstreetmap.org" ||
    h === "assets.ion.cesium.com" ||
    h === "assets.cesium.com" ||
    h.endsWith(".virtualearth.net")
  );
}
const isLib = (u) =>
  (u.hostname === "cdn.jsdelivr.net" && /@\d/.test(u.pathname)) ||
  (u.hostname === "unpkg.com" && /@\d/.test(u.pathname)) ||
  u.hostname === "fonts.gstatic.com" ||
  u.hostname === "fonts.googleapis.com";

/** Cache-Schlüssel ohne Zugangsschlüssel (ändern sich, Kachel bleibt gleich) */
function cacheKey(u) {
  const k = new URL(u.href);
  k.searchParams.delete("access_token");
  return k.href;
}

let puts = 0;
async function trim(c) {
  const keys = await c.keys();
  if (keys.length > TILE_MAX) await Promise.all(keys.slice(0, keys.length - TILE_MAX).map((k) => c.delete(k)));
}

async function cacheFirst(req, u, cacheName) {
  const key = cacheKey(u);
  // in allen Speichern suchen (laufend + gespeicherte Planungsgebiete)
  const hit = await caches.match(key, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && (res.type === "cors" || res.type === "basic")) {
    const copy = res.clone();
    caches.open(cacheName).then(async (c) => {
      await c.put(key, copy);
      if (cacheName === TILE_CACHE && ++puts % 400 === 0) trim(c);
    });
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    // Seitenaufrufe: eigene Anfrage (Navigations-Requests lassen sich nicht mit Optionen kopieren)
    const net =
      req.mode === "navigate"
        ? fetch(req.url, { cache: "no-store", credentials: "same-origin" })
        : fetch(req, { cache: "no-cache" });
    e.respondWith(
      net
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: false }).then((r) => r || caches.match("./index.html"))),
    );
    return;
  }
  if (isTile(u)) e.respondWith(cacheFirst(req, u, TILE_CACHE));
  else if (isLib(u)) e.respondWith(cacheFirst(req, u, LIB_CACHE));
  else if (u.hostname === "api.cesium.com")
    // ion-Endpunkte: aktuell vom Server, ohne Netz aus dem Speicher
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(LIB_CACHE).then((c) => c.put(cacheKey(u), copy));
          }
          return res;
        })
        .catch(() => caches.match(cacheKey(u)).then((r) => r || Response.error())),
    );
});
