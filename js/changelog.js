// Changelog und „Neu in dieser Version“-Popup.
// Neue Versionen OBEN eintragen (version = Zahl wie in index.html "vNN"); CHANGELOG.md parallel pflegen.

export const CHANGELOG = [
  {
    version: 45,
    date: "2026-12-23",
    title: "Briefing-Übersicht mit Luftbild",
    items: [
      "Briefing-Paket: Die Übersicht zeigt IP, Landezonen, Anflug- und Abflugwege jetzt auf dem <b>Satelliten-/Luftbild</b> (GIS-Portal bzw. Google) statt auf weißem Grund, mit Maßstab und Nordpfeil. Beschriftungen verdecken die Routen nicht mehr.",
    ],
  },
  {
    version: 44,
    date: "2026-12-23",
    title: "LZ-Prüfung, Sicht auf die LZ, Missionen, Briefing-Paket",
    items: [
      "<b>🔍 LZ prüfen</b> (in jeder LZ-Karte): Hangneigung und Hangrichtung, Platz für das Muster im LZ-Durchmesser, nächstes Hindernis, freie An- und Abflugsektoren als Rose sowie die günstigsten Kurse. Der LZ-Durchmesser lässt sich dort direkt ändern.",
      "<b>Sicht auf die LZ</b>: berechnet, ab wo die LZ aus dem Cockpit durchgehend zu sehen ist und was sie davor verdeckt (Gelände, Wald, Gebäude) – im Höhenprofil als grün/roter Balken, auf der Zeitleiste als Marke „SICHT“ und in der LZ-Prüfung mit Vergleich bei 100 ft mehr Höhe.",
      "<b>📁 Missionen speichern / laden</b> (oben im Panel): Planungen unter einem Namen im Browser ablegen, als Datei exportieren und auf einem anderen PC importieren – ohne Server und ohne Link.",
      "<b>📑 Briefing-Paket (PDF)</b> (unten im Panel): Übersicht mit Zeiten, Reihenfolge und Hinweisen, dazu Approach Plate und LZ-Blatt (Höhenprofil, Sektoren, LZ-Prüfung) für jeden Anflug; einzelne Seiten abwählbar.",
    ],
  },
  {
    version: 43,
    date: "2026-12-15",
    title: "Höhenprofil als Seitenansicht",
    items: [
      "Neu: <b>Höhenprofil als Seitenansicht</b> (⛰ Profil in der Steuerleiste, Taste G). Es zeigt Gelände, Hindernisse nach Art (Gebäude, Bäume/Wald, Masten/Türme, Leitungen), die geplante Flughöhe, IP, LZ und die aktuelle Position, dazu Höhe und Abstand über Grund bzw. Hindernis.",
    ],
  },
  {
    version: 42,
    date: "2026-12-15",
    title: "Video-Aufnahme wieder in Echtzeit",
    items: [
      "Video-Aufnahme wieder wie vor v41: Aufnahme in Echtzeit, ohne langes Rendern und Puffern.",
    ],
  },
  {
    version: 41,
    date: "2026-12-15",
    title: "Hochauflösendes, flüssiges Video; Google-Luftbild wählbar",
    items: [
      "<b>Video-Aufnahme</b> neu: Der Anflug wird Bild für Bild gerendert – bis 2560 px Breite, gleichmäßig 30 fps, kein Ruckeln mehr. Vor jedem Bild wird auf die Luftbild- und 3D-Kacheln gewartet, mit höherer Kachelauflösung als am Bildschirm. Fortschritt mit Restzeit; Abbrechen mit dem Knopf, V oder Esc.",
      "Google-Satellitenbilder sind weiterhin wählbar: unter Einstellungen → Luftbild (Automatisch / Intranet-WMS / Google), in der Kartenauswahl über das Layer-Menü (die Wahl bleibt gespeichert) und für die Approach Plate als eigener Hintergrund „Luftbild Google“ neben „Luftbild Intranet-WMS“.",
    ],
  },
  {
    version: 40,
    date: "2026-12-10",
    title: "GIS-Portal-Luftbilder voreingestellt",
    items: [
      "Luftbilder aus dem <b>GIS-Portal</b> sind jetzt fest voreingestellt – nichts mehr eintragen. Luftbild „Automatisch“ (neuer Standard): im Intranet kommen die Luftbilder für 3D-Globus, Kartenauswahl und Approach Plate vom GIS-Portal, außerhalb still von Google.",
      "Unter Einstellungen → Luftbild lässt sich die Quelle auch fest auf „Intranet-WMS“ oder „Google Satellit“ stellen.",
    ],
  },
  {
    version: 39,
    date: "2026-12-10",
    title: "Luftbilder aus eigenem WMS (Intranet)",
    items: [
      "Eigener <b>Luftbilddienst (WMS)</b>, z. B. das GIS-Portal im Intranet: unter „🔑 API-Schlüssel &amp; Luftbilddienst“ Adresse und Layer eintragen, dann unter <i>Luftbild</i> „Intranet-WMS“ wählen. Gilt für 3D-Globus, Kartenauswahl und Approach Plate.",
      "Adresse und Layer bleiben nur in diesem Browser gespeichert und werden nicht in Missions-Links weitergegeben. Ist der Dienst nicht erreichbar (z. B. außerhalb des Intranets), wird automatisch Google verwendet.",
    ],
  },
  {
    version: 38,
    date: "2026-12-09",
    title: "Anflugreihenfolge, Plate-Darstellung, Überflug von Hindernissen",
    items: [
      "Neue <b>Anflugreihenfolge am IP</b> unter den Landezonen: Luftfahrzeuge mit ⠿ ziehen oder ▲▼ umsortieren. Standard-Abstand 3 s (einstellbar), je Luftfahrzeug auch ein eigener Abstand zum Vorgänger. Das Feld „IP-Zeit“ je LZ entfällt (bisherige Zeiten werden übernommen).",
      "Approach Plate: neue Auswahl <b>Darstellung</b> (im Panel und als 👁 im Plate-Fenster) – je Seite festlegen, was gezeichnet wird (andere LZs, Namen, Overshoot headings, Hubschrauber, Hindernisse, Abstandsmaße …). Standard alles an; „Nur eigene LZ“ für viele Luftfahrzeuge.",
      "Flugprofil: Bäume, Wald, Gebäude, Leitungen und Masten werden nur noch mit ca. 10 ft Abstand überflogen statt in voller Anflughöhe; über Grund bleibt die eingestellte Höhe. Dadurch kein starkes Steigen und Sinken mehr über Waldkanten.",
    ],
  },
  {
    version: 37,
    date: "2026-12-07",
    title: "Approach-Plate-Knopf gut sichtbar unten",
    items: [
      "Der Knopf <b>📄 Approach Plate erstellen</b> sitzt jetzt ganz unten im Menü, gelb hervorgehoben und genauso gut erkennbar wie „▶ Anflug starten“.",
    ],
  },
  {
    version: 36,
    date: "2026-12-04",
    title: "Overpass nur noch über Server in Deutschland/EU",
    items: [
      "Datenschutz/OPSEC: OSM-Abfragen (Hindernisse, Gebäude) gehen nur noch an Overpass-Server in Deutschland/EU; der russische Ausweichserver (maps.mail.ru) ist entfernt.",
    ],
  },
  {
    version: 35,
    date: "2026-12-04",
    title: "Hinweis auf Hot LZ",
    items: [
      "Neu im Planungspanel ganz unten: Hinweis auf <b>Hot LZ</b>, den Hubschrauber-Simulator zum Selberfliegen in Google-3D-Gelände (öffnet in neuem Tab).",
    ],
  },
  {
    version: 34,
    date: "2026-12-04",
    title: "Betankungssonde der CH-47 auf Tankhöhe",
    items: [
      "CH-47F: Luftbetankungssonde sitzt jetzt wie bei der MH-47G auf Höhe des rechten Seitentanks (nicht mehr auf Cockpithöhe) und ragt von dort weit über die Nase hinaus.",
    ],
  },
  {
    version: 33,
    date: "2026-12-04",
    title: "SEQUENCE als Callsigns · Symbole CH-47 und H145M",
    items: [
      "Approach Plate: SEQUENCE zeigt die Anflugreihenfolge als Callsigns (z. B. „HAWK 11 › HAWK 12 › HAWK 13“) statt nur einer Zahl.",
      "Hubschraubersymbol CH-47: rote Querstriche wie bei der CH-53 knapp vor Nase und Heck; die gelbe Markierung (Linie, Kreuz, Dreieck, Rechteck) grenzt direkt an die roten Striche.",
      "Hubschraubersymbol H145M: die gelbe Markierung liegt jetzt über dem Hubschrauber statt unter den Rotorblättern.",
    ],
  },
  {
    version: 32,
    date: "2026-12-04",
    title: "Overshoot-Pfeile in 3D · TAP ohne Verdeckungen · CH-47 grau",
    items: [
      "Approach Plate: der Go-around-Pfeil liegt jetzt in der untersten Ebene und verdeckt nichts mehr.",
      "Approach Plate links: Uhrzeit-/Sonne-/Mond-Kasten, Beschriftungen und Nordpfeil weichen Routen und Landezonen aus (wählen z. B. eine andere Ecke).",
      "3D: Solange ein Luftfahrzeug in der LZ steht oder schwebt, zeigt ein Pfeil in seiner Farbe das Overshoot heading (mit Callsign und °M) – fürs Briefing sieht man auf einen Blick, wer wohin abfliegt.",
      "CH-47F jetzt grau (wie H145M) und mit Luftbetankungssonde vorne rechts wie die MH-47G.",
    ],
  },
  {
    version: 31,
    date: "2026-12-04",
    title: "Hover pro LZ",
    items: [
      "<b>Im Hover bleiben</b> ist jetzt pro LZ einstellbar (Häkchen und Hover-Höhe in ft direkt in der LZ-Karte).",
      "Mit Hover endet der Anflug direkt in der eingestellten Hover-Höhe (statt in 10 ft und anschließendem Steigen); zur Landung weiterhin 10 ft, dann senkrecht aufsetzen.",
    ],
  },
  {
    version: 30,
    date: "2026-12-04",
    title: "Ground time · Overshoot heading · Hover-Option · Go around auf der TAP",
    items: [
      "Approach Plate: Datum/Uhrzeit-Feld oben links ist jetzt breit genug (Text lief rechts über den Rand).",
      "„Bodenzeit“ heißt jetzt <b>Ground time</b> und wird in Sekunden eingegeben; „Abflug °M“ heißt <b>Overshoot heading</b>.",
      "Approach Plate: Overshoot headings aller anderen Luftfahrzeuge dezent als dünne weiße Pfeile (die eigenen Daten bleiben gelb und dominant).",
      "Jeder Anflug endet in 10 ft Hover, dann senkrechte Landung. Neu: <b>Im Hover bleiben</b> (Einstellungen) – das Luftfahrzeug landet nicht, sondern hält die eingestellte Hover-Höhe (ft) für die Ground time.",
      "Approach Plate: großer roter, gebogener <b>Go-around-Pfeil</b> (links oder rechts herum) am Rand des LZ-Details, wählbar unter „Go around (Formation)“; auch im PowerPoint-Export.",
    ],
  },
  {
    version: 29,
    date: "2026-12-03",
    title: "Kleineres Planungsgebiet · nur Google-Luftbild · Hindernisfreiheit",
    items: [
      "Planungsgebiet deutlich kleiner: nur noch ±3 km um die Landezone(n); der Routenteil außerhalb wird bei Bedarf online ergänzt.",
      "Deconfliction: gelb unter 100 m, rot unter 50 m.",
      "Zügigerer Abflug: kurzes Abheben, Drehen auf den Abflugkurs schon im Steigen, kräftiger beschleunigen.",
      "Nach dem Abheben läuft jede Maschine 20 s weiter und bleibt dann eingefroren stehen (wird nicht mehr ausgeblendet).",
      "Neuer Anflug: Hubschrauber des vorherigen Anflugs werden vollständig entfernt.",
      "Luftbilder ausschließlich von Google-Satellit (3D-Globus, Kartenauswahl und Approach Plate).",
      "Landeanflug und Abflug halten mindestens 10 m Abstand über Hindernissen (Bäume, Masten, Gebäude); bei Hindernissen direkt an der LZ wird höher geschwebt und senkrecht abgestiegen.",
    ],
  },
  {
    version: 28,
    date: "2026-12-03",
    title: "Rote Querstriche an großen Hubschraubern",
    items: [
      "Hubschraubersymbole CH-53 und CH-47 auf der Approach Plate mit den roten Querstrichen über und unter dem Symbol (wie in der CH-53-Vorlage), bei allen Chalk-Nummern.",
    ],
  },
  {
    version: 27,
    date: "2026-12-03",
    title: "TAP als PowerPoint · Symbole · Maschinen wechseln",
    items: [
      "<b>Approach Plate als PowerPoint</b> (⬇ PowerPoint): Kopfzeile als Tabelle, Karten als Bilder, alle Linien, Kreise, Beschriftungen und Symbole als einzelne, bearbeitbare Objekte.",
      "<b>Hubschraubersymbole maßstabsgetreu</b> im LZ-Detail der Plate (Draufsicht in Landerichtung, Chalk-Markierung nach Reihenfolge am IP): CH-53, CH-47 und LUH (H145M); auch die anderen LZs im Ausschnitt.",
      "Leitungen, Masten und Hindernisse sind auf der Plate jetzt rot eingezeichnet (Hindernisse mit Höhe in ft).",
      "Mehrere Hubschrauber: alle Rümpfe werden wieder korrekt dargestellt (vorher waren bei den anderen nur die Rotoren zu sehen).",
      "Während des Anflugs zu jeder Maschine wechseln: Auswahl ◎ in der Steuerleiste, Tab-Taste oder Klick in die Verkehrsbox.",
      "Hubschrauber werden 10 s nach dem Abheben ausgeblendet; die Kamera fährt dann zur Landezone.",
      "Neue LZs bekommen standardmäßig 3 s Abstand am IP. Der Anflug in Reihe bis zum IP zählt nicht mehr als Konflikt.",
      "Musterbezeichnung „CH-53“ statt „CH-53G“.",
      "Kartenauswahl: Luftbild robuster (Esri → Google → Bing → Esri als Bild) und neue Auswahl „Luftbild (Google)“; auch für die Plate.",
      "Google 3D: Kacheln werden auch bei schneller Kamerabewegung vollständig nachgeladen, mehr Zwischenspeicher, längeres Warten vor dem Start.",
    ],
  },
  {
    version: 26,
    date: "2026-12-03",
    title: "Mehrere LZs · Deconfliction · Offline-Gebiet",
    items: [
      "<b>Mehrere Landezonen</b> mit gemeinsamem IP: je LZ Name, Muster, Callsign, IP-Zeit, <b>Bodenzeit</b> und <b>Abflugkurs</b>; eigene LZ mit ★ wählen.",
      "Alle Luftfahrzeuge fliegen gleichzeitig im 3D-Anflug, Callsign und Muster stehen über jedem Luftfahrzeug (Taste L blendet sie aus).",
      "<b>Deconfliction</b>: kleinster Abstand zu jedem anderen Luftfahrzeug und Annäherung an die eigene LZ – im Start-Hinweis, als ⚠ auf der Zeitleiste und live in der Verkehrsbox (Abstand, Uhrzeit-Richtung, Höhe).",
      "Neue Phasen: SAFE DOWN (Bodenzeit), ABHEBEN mit Pedaldrehung und ABFLUG auf dem geplanten Kurs.",
      "Approach Plate: auswählbar, welche LZ dargestellt wird; die anderen LZs sind eingezeichnet. Anflugzeit, Sonne und Mond gelten je LZ.",
      "Cockpitrahmen standardmäßig aus – freie Sicht nach vorne, auch beim Verzögern (unter <i>Daten &amp; Darstellung</i> wieder einschaltbar).",
      "<b>Planungsgebiet offline speichern</b>: OSM-Gebäude, Hindernisse, Wald sowie Luftbild- und Geländekacheln für das Gebiet einmal laden – Änderungen innerhalb des Gebiets brauchen danach keinen Download mehr.",
      "Luftbild- und Geländekacheln werden generell im Browser zwischengespeichert (spart Datenvolumen bei langsamer Verbindung).",
    ],
  },
  {
    version: 25,
    date: "2026-11-26",
    title: "Neuigkeiten-Fenster bleibt offen",
    items: [
      "Das Neuigkeiten-Fenster bleibt offen, bis es manuell geschlossen wird – es wird nicht mehr durch das automatische Neuladen beim Update weggeklickt.",
      "Erscheint erst, wenn die App fertig geladen ist; ein Update-Neuladen wartet, solange das Fenster offen ist.",
    ],
  },
  {
    version: 24,
    date: "2026-11-26",
    title: "Updates kommen sofort an",
    items: [
      "Die App prüft beim Öffnen (und beim Zurückwechseln in den Tab), ob eine neue Version veröffentlicht ist, und lädt sie automatisch – kein veralteter Stand mehr aus dem Browser-Cache.",
      "Läuft gerade ein Anflug oder eine Videoaufnahme, wird nicht neu geladen, sondern nur ein Hinweis angezeigt.",
    ],
  },
  {
    version: 23,
    date: "2026-11-26",
    title: "Neuigkeiten & Changelog",
    items: [
      "Nach jedem Update erscheint einmalig ein Fenster mit den Neuerungen seit dem letzten Besuch.",
      "Vollständiger Changelog jederzeit über die Versionsnummer oben im Panel oder „📋 Changelog“ unter <i>Daten &amp; Darstellung</i>.",
    ],
  },
  {
    version: 22,
    date: "2026-11-26",
    title: "Anflugzeit · Sonne & Mond",
    items: [
      "Datum und Uhrzeit (Ortszeit oder Zulu) für IP-Überflug oder Landung eingeben – Sonnen- und Mondstand an der LZ werden berechnet.",
      "Mond: Azimut, Höhe, Richtung zum Kurs, <b>Beleuchtung in %</b>, Phase, Größe und Helligkeit; Sonne: Azimut, Höhe, Richtung.",
      "Lichtlevel (Tag/Dämmerung/HLL/LLL), Auf-/Untergänge und BMNT/EENT, Himmelsdiagramm mit Blendzone und NVG-Sichtfeld.",
      "Auswirkungen auf den Anflug im Klartext (z. B. „Sonne von vorne: starke Blendung“).",
      "Simulation: <b>Blendung</b> bei Sonne von vorne; <b>NVG-Auto-Gain</b> regelt beim Blick in den Mond herunter und dunkelt die Außensicht ab (mit Halo).",
      "Sonne/Mond auf dem HUD-Kursband, Warnungen, Infobox auf der Approach Plate, Zeit im Missions-Link.",
    ],
  },
  {
    version: 21,
    date: "2026-11-12",
    title: "Schneller laden",
    items: [
      "Approach Plate lädt nur noch 2D-Daten (ohne 3D-Aufbau).",
      "OSM-Abfragen parallel und gestaffelt, 14 Tage Zwischenspeicher im Browser.",
      "Gebäudehöhen für Cesium ion aus OSM-Grundrissen, kürzeres Warten beim Start.",
    ],
  },
  {
    version: 20,
    date: "2026-11-11",
    title: "Tutorial",
    items: ["Bebildertes Tutorial beim ersten Start, jederzeit über <b>?</b> erneut aufrufbar."],
  },
  {
    version: 19,
    date: "2026-10-25",
    title: "H145M LUH SOF",
    items: ["Neues Hubschraubermodell H145M LUH SOF mit eigenem Cockpitrahmen."],
  },
  {
    version: 18,
    date: "2026-10-20",
    title: "Screenshot, Video & Web-App",
    items: [
      "HUD-Meldungen PASSING IP X-n und SAFE DOWN.",
      "Screenshot (S) und Video des gesamten Anflugs (V).",
      "Luftbild-Fallback in der Kartenauswahl, als Web-App installierbar.",
    ],
  },
  {
    version: 17,
    date: "2026-10-19",
    title: "Plate-Luftbildquellen",
    items: [
      "Luftbildquelle der Plate wählbar (Esri, Bing, 3D-Globus) mit Diagnosezeile.",
      "3D-Darstellung pausiert, solange die Plate offen ist.",
    ],
  },
  {
    version: 16,
    date: "2026-10-19",
    title: "Höhenprofil „Konstant über LZ“",
    items: ["Neues Höhenprofil mit konstanter Höhe über LZ-Elevation; Kartenhintergrund der Plate wählbar."],
  },
  {
    version: 15,
    date: "2026-10-19",
    title: "Luftbild-Ersatz",
    items: ["Luftbild über Bing (Cesium ion), wenn der Esri-Server gesperrt ist; leere Kacheln werden erkannt."],
  },
  {
    version: 14,
    date: "2026-10-19",
    title: "Plate: Globus-Aufnahme",
    items: ["Ersatz-Luftbild für die Plate als Senkrechtaufnahme aus dem 3D-Globus."],
  },
  {
    version: 13,
    date: "2026-10-19",
    title: "Plate-Diagnose",
    items: ["Diagnose der Luftbildquellen, gespiegelte Globus-Kacheln korrigiert."],
  },
  {
    version: 12,
    date: "2026-10-19",
    title: "Cesium ion als Standard",
    items: ["Cesium ion ist Standard-Geodatenquelle; Plate-Luftbild über Globus/Bing."],
  },
  {
    version: 11,
    date: "2026-10-19",
    title: "Target Approach Plate",
    items: ["Approach Plate nach Vorlage (PNG/PDF), eingebauter Cesium-ion-Token."],
  },
  {
    version: 10,
    date: "2026-10-17",
    title: "Einheiten",
    items: ["Höhenregler-Skala korrigiert, globale Umschaltung NM/km."],
  },
  {
    version: 9,
    date: "2026-10-17",
    title: "Robustere OSM-Abfragen",
    items: ["OSM-Abfragen robuster, Lade-Ergebnis wird angezeigt."],
  },
  {
    version: 8,
    date: "2026-10-17",
    title: "Erste Versionen",
    items: [
      "Anflugsimulator IP → TGT auf 3D-Gelände mit Luftbild, Cockpit/Außen/LZ-Ansicht, Tag/NVG, HUD.",
      "Kartenauswahl und GPS-Position für TGT/IP, Hindernisse und Vegetation in 3D, Konturenflug.",
      "Mobile Darstellung, Datenlücken im Gelände gefüllt, Versionsanzeige.",
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;
const SEEN_KEY = "ip2tgt.seenVersion";
const TUT_KEY = "ip2tgt.tutorialSeen";

const get = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* privat / blockiert */
  }
};

const fmtDate = (d) => d.split("-").reverse().join(".");
const entryHtml = (e) => `
  <article class="cl-entry">
    <h3><span class="cl-ver">v${e.version}</span>${e.title}<span class="cl-date">${fmtDate(e.date)}</span></h3>
    <ul>${e.items.map((i) => `<li>${i}</li>`).join("")}</ul>
  </article>`;

/**
 * Popup nach Updates + vollständiger Changelog.
 * Neue Nutzer (Tutorial noch nicht gesehen) bekommen kein Popup – das Tutorial erklärt alles.
 */
export function initChangelog() {
  const dlg = document.getElementById("clDlg");
  const body = dlg.querySelector(".cl-body");
  const title = dlg.querySelector(".cl-title");
  const allBtn = document.getElementById("clAll");

  function open(sinceVersion = null) {
    const news = sinceVersion == null ? [] : CHANGELOG.filter((e) => e.version > sinceVersion);
    const list = news.length ? news : CHANGELOG;
    title.textContent = news.length ? `Neu in v${APP_VERSION}` : "Changelog";
    body.innerHTML = list.map(entryHtml).join("");
    allBtn.hidden = !news.length;
    body.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
  }
  // Erst beim manuellen Schließen als gelesen merken – wird die Seite vorher neu geladen,
  // erscheint das Popup erneut.
  dlg.addEventListener("close", () => set(SEEN_KEY, String(APP_VERSION)));

  allBtn.addEventListener("click", () => open());
  document.getElementById("clClose").addEventListener("click", () => dlg.close());
  document.getElementById("clOk").addEventListener("click", () => dlg.close());

  const seen = parseInt(get(SEEN_KEY), 10);
  const known = !!get(TUT_KEY);
  let pending = null;
  if (!known && !isFinite(seen)) set(SEEN_KEY, String(APP_VERSION)); // Erstbesuch: Tutorial statt Popup
  else if (!isFinite(seen)) pending = 21; // Nutzer, die vor v23 da waren: ab v22 zeigen
  else if (seen < APP_VERSION) pending = seen;

  return {
    open: () => open(),
    /** Neuigkeiten zeigen – von der App aufgerufen, wenn der Start fertig ist */
    showNews() {
      if (pending == null || dlg.open) return;
      open(pending);
      pending = null;
    },
  };
}
