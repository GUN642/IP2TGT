// Bebildertes Tutorial: erscheint beim ersten Öffnen der Seite, später über „?“ im Panel
// (oder Taste ?) jederzeit wieder aufrufbar.

const SEEN_KEY = "ip2tgt.tutorialSeen";
const IMG = "img/tutorial/";

const STEPS = [
  {
    title: "Willkommen bei IP2TGT",
    img: ["cockpit.jpg"],
    html: `<p>IP2TGT simuliert den <b>Hubschrauber-Anflug vom Initial Point (IP) zur Landezone (TGT/LZ)</b> –
      auf echtem 3D-Gelände mit Luftbildern, Gebäuden, Wald und Hindernissen, aus dem Cockpit oder von außen,
      bei Tag oder nachts unter NVG.</p>
      <p>Die nächsten Schritte zeigen in etwa einer Minute alles Wichtige. Du kannst das Tutorial jederzeit über
      <span class="key">?</span> oben im Planungspanel wieder öffnen.</p>`,
  },
  {
    title: "1 · Landezone eingeben",
    img: ["p_tgt.png"],
    html: `<p>Oben im Panel trägst du die <b>Landezone (TGT)</b> ein – als MGRS oder Lat/Lon, z. B.:</p>
      <ul>
        <li><code>32U NB 20005 62607</code> oder kurz <code>NB 2000 6260</code></li>
        <li><code>51.1146, 9.2858</code> · <code>N51 06.876 E009 17.148</code></li>
      </ul>
      <p>Daneben: <b>Karte</b> (Punkt auf der Karte wählen) und <b>GPS</b> (aktuellen Standort übernehmen).
      Darunter je LZ: <b>Muster</b>, <b>Callsign</b>, <b>Ground time</b> (s) und <b>Overshoot heading</b>.</p>
      <p><b>🔍 LZ prüfen</b> zeigt Hangneigung, Platz, Hindernisse, freie An-/Abflugsektoren und ab wo die LZ in Sicht ist.</p>`,
  },
  {
    title: "1b · Mehrere LZs & Deconfliction",
    img: ["multi.jpg"],
    html: `<p>Mit <b>＋ Weitere LZ / Luftfahrzeug</b> planst du mehrere Hubschrauber über <b>einen gemeinsamen IP</b> –
      jeder landet in seiner eigenen LZ.</p>
      <ul>
        <li><b>Anflugreihenfolge am IP</b>: Liste unter den LZs – mit ⠿ ziehen oder ▲▼ umsortieren. Standard-Abstand 3 s (einstellbar), je Luftfahrzeug auch ein eigener Abstand zum Vorgänger.</li>
        <li><b>Ground time</b> (Sekunden): wie lange es in der LZ steht (bzw. im Hover bleibt); danach hebt es ab und fliegt auf dem <b>Overshoot heading</b> weg. Zur Landung endet der Anflug in 10 ft; mit <i>Im Hover bleiben</i> (je LZ) endet er direkt in der eingestellten Hover-Höhe (ft) und das Luftfahrzeug landet nicht.</li>
        <li><b>★ Eigene</b>: das Luftfahrzeug, in dessen Cockpit du sitzt (HUD, Telemetrie).</li>
      </ul>
      <p>Im 3D-Anflug fliegen alle gleichzeitig, mit Callsign über dem Luftfahrzeug. Die Box <b>Verkehr</b> zeigt Abstand,
      Uhrzeit-Position und Höhe der anderen sowie den geringsten Abstand im ganzen Ablauf (⚠ auf der Zeitleiste).
      Mit <b>◎</b> in der Steuerleiste, <kbd>Tab</kbd> oder einem Klick in die Verkehrsbox wechselst du zu einer anderen
      Maschine. 20 s nach dem Abheben wird eine Maschine eingefroren, die Kamera fährt zur Landezone.</p>`,
  },
  {
    title: "2 · Auf der Karte wählen",
    img: ["map.jpg"],
    html: `<ul>
        <li>Oben <b>TGT setzen</b> oder <b>IP setzen</b> wählen, dann in die Karte tippen – Marker lassen sich verschieben.</li>
        <li>Suchfeld: Ortsname oder Koordinate eingeben.</li>
        <li>Rechts oben: Luftbild, Topografisch oder OpenStreetMap.</li>
        <li>Unten stehen MGRS, Kurs und Distanz IP → TGT live; <b>Übernehmen</b> trägt alles ins Panel ein.</li>
      </ul>`,
  },
  {
    title: "3 · Anflug festlegen",
    img: ["p_ip.png"],
    html: `<ul>
        <li><b>IP-Koordinate:</b> IP wie die LZ eingeben (Karte oder GPS ebenfalls möglich).</li>
        <li><b>Kurs &amp; Distanz:</b> ohne IP einfach Final Course (MAG oder TRUE) und Entfernung (NM oder km) angeben – der IP wird berechnet.</li>
      </ul>
      <p>Darunter siehst du sofort Kurs (°M/°T), Distanz, ETE, Missweisung und LZ-Elevation.</p>`,
  },
  {
    title: "4 · Flugprofil und Muster",
    img: ["p_profile.png"],
    html: `<ul>
        <li><b>Geländefolgend:</b> hält die eingestellte Radarhöhe über Gelände und Hindernissen.</li>
        <li><b>Konstant über LZ:</b> fliegt gerade in LZ-Elevation + Anflughöhe bis zur Verzögerung.</li>
        <li>Anflughöhe (Standard 100 ft AGL) und Ground Speed (Standard 80 kt) per Regler oder Zahl; unter <i>Erweitert</i> Verzögerungspunkt, Vorlauf und Sinkrate.</li>
        <li>Muster je LZ: <b>CH-53</b>, <b>CH-47F</b> oder <b>H145M LUH SOF</b>.</li>
      </ul>`,
  },
  {
    title: "5 · Anflug starten",
    img: ["controls.png"],
    html: `<p>Unten im Panel auf <b>▶ Anflug starten</b> – danach steuerst du alles über die Leiste unten:</p>
      <ul>
        <li>Pause/Weiter, Neustart, Zeitraffer 0,25×–16×</li>
        <li>Zeitleiste zum Spulen, mit Marken für IP, Verzögerung (DEC) und Hover (HOV)</li>
        <li>Ansicht <b>Cockpit · Außen · LZ · Frei</b>, <b>Tag/NVG</b>, HUD, NVG-Röhre 40°, <b>⛰ Profil</b> = Höhenprofil als Seitenansicht mit Hindernissen (G)</li>
        <li><b>Kamera</b> = Screenshot, <b>REC</b> = Video des ganzen Anflugs, Vollbild</li>
      </ul>
      <p>Im Cockpit schaust du dich mit Maus bzw. Finger um; Doppelklick setzt den Blick zurück.</p>`,
  },
  {
    title: "6 · Das HUD lesen",
    img: ["cockpit.jpg"],
    html: `<ul>
        <li><b>Oben:</b> Kursband mit Steuerkurs (°M).</li>
        <li><b>Mitte:</b> LZ-Kasten mit Distanz, IP-Raute, Flugbahnvektor (Kreis) und Leitlinie zur LZ.</li>
        <li><b>Links:</b> Ground Speed und Steig-/Sinkrate · <b>rechts:</b> Radarhöhe (R…) und MSL-Höhe.</li>
        <li><b>Unten:</b> Distanz und Zeit bis TGT sowie die Flugphase.</li>
        <li>Meldungen: <code>PASSING IP: X-n</code>, <code>VERZÖGERN</code>, <code>SAFE DOWN</code>; ⚠ warnt vor Leitungen und Masten voraus.</li>
      </ul>`,
  },
  {
    title: "7 · Nacht mit NVG",
    img: ["nvg.jpg"],
    html: `<p><b>NVG</b> schaltet auf das grüne Phosphorbild mit Rauschen um, <b>40°</b> begrenzt das Sichtfeld auf die Röhre.</p>
      <p>Weitere Ansichten: <b>Außen</b> (Kamera um den Hubschrauber drehen und zoomen), <b>LZ</b> (Beobachter an der Landezone), <b>Frei</b>.</p>`,
  },
  {
    title: "8 · Target Approach Plate",
    img: ["plate.jpg"],
    html: `<p>Im Panel unter <i>Target Approach Plate</i> die <b>Landezone</b> wählen (bei mehreren LZs), Sequence,
      Alternate usw. ergänzen und den gelben Knopf <b>📄 Approach Plate erstellen</b> ganz unten wählen. LZ-Name, Callsign und Overshoot heading kommen aus der LZ. Optional zeigt ein roter Pfeil die Go-around-Richtung der Formation.</p>
      <ul>
        <li>Links die Strecke IP → TGT mit Distanzmarken, Kurs und Zeit, rechts das LZ-Detail mit Abständen zu Hindernissen.</li>
        <li>Die übrigen LZs vom selben IP sind gestrichelt eingezeichnet; Hubschraubersymbole maßstabsgetreu mit Chalk-Markierung.</li>
        <li><b>Darstellung</b> (im Panel oder 👁 im Plate-Fenster): je Seite wählen, was gezeichnet wird – z. B. bei vielen Luftfahrzeugen nur die eigene LZ.</li>
        <li>Leitungen, Masten und Hindernisse sind rot eingezeichnet.</li>
        <li>Hintergrund oben umschaltbar: Luftbild Google, 3D-Globus, Topo oder OSM.</li>
        <li>Export als <b>PowerPoint</b> (alles bearbeitbar), <b>PNG</b> oder <b>Drucken/PDF</b> (A4 quer).</li>
      </ul>`,
  },
  {
    title: "9 · Briefing, Teilen, App",
    img: ["chase.jpg"],
    html: `<ul>
        <li><b>📑 Briefing-Paket (PDF)</b> unten im Panel: Übersicht mit Zeiten, Approach Plates und LZ-Blätter aller Anflüge in einer Datei.</li>
        <li><b>📁 Missionen</b> oben im Panel: Planung im Browser speichern oder als Datei weitergeben (kein Server).</li>
        <li><b>Screenshot</b> (Kamera-Knopf, Taste S) und <b>Video</b> (REC, Taste V) – die Aufnahme startet am Anfang und endet nach der Landung.</li>
        <li><b>Link</b> im Panel kopiert die Mission als teilbaren Link.</li>
        <li><b>⤓ Als App installieren</b> unter <i>Daten &amp; Darstellung</i> (iPhone: Teilen → Zum Home-Bildschirm).</li>
        <li><b>📦 Planungsgebiet speichern</b>: Luftbilder, Gelände und OSM-Daten rund um alle Routen einmal laden –
        danach geht jede Änderung im Gebiet ohne neuen Download (gut bei langsamem Netz).</li>
        <li>Der Cockpitrahmen ist ausgeblendet (freie Sicht); unter <i>Daten &amp; Darstellung</i> wieder einschaltbar.</li>
      </ul>
      <p class="keys">Tasten: <span class="key">Leertaste</span> Start/Pause · <span class="key">1</span>–<span class="key">4</span> Ansichten ·
      <span class="key">N</span> NVG · <span class="key">H</span> HUD · <span class="key">T</span> 40° · <span class="key">G</span> Profil · <span class="key">+</span>/<span class="key">−</span> Zeitraffer ·
      <span class="key">L</span> Callsigns · <span class="key">P</span> Panel · <span class="key">F</span> Vollbild · <span class="key">?</span> Tutorial</p>
      <p class="muted small">Trainings- und Visualisierungswerkzeug – nicht für die reale Einsatz- oder Flugplanung.</p>`,
  },
];

export function initTutorial() {
  const dlg = document.getElementById("tutDlg");
  const fig = dlg.querySelector(".tut-fig");
  const title = dlg.querySelector(".tut-title");
  const body = dlg.querySelector(".tut-body");
  const count = dlg.querySelector(".tut-count");
  const dots = dlg.querySelector(".tut-dots");
  const prev = document.getElementById("tutPrev");
  const next = document.getElementById("tutNext");
  let i = 0;

  dots.innerHTML = STEPS.map(
    (s, k) => `<button type="button" aria-label="Schritt ${k + 1}: ${s.title.replace(/^\d+ · /, "")}"></button>`,
  ).join("");
  dots.querySelectorAll("button").forEach((b, k) => b.addEventListener("click", () => show(k)));

  function show(k) {
    i = Math.max(0, Math.min(STEPS.length - 1, k));
    const s = STEPS[i];
    fig.className = "tut-fig" + (s.img.some((f) => f.endsWith(".png")) ? " ui" : "");
    fig.innerHTML = s.img.map((f) => `<img src="${IMG}${f}" alt="" decoding="async" />`).join("");
    title.textContent = s.title;
    body.innerHTML = s.html;
    body.scrollTop = 0;
    count.textContent = `${i + 1} / ${STEPS.length}`;
    dots.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    prev.disabled = i === 0;
    next.textContent = i === STEPS.length - 1 ? "Los geht’s" : "Weiter →";
  }

  function open(k = 0) {
    // einmal gezeigt = gesehen (auch wenn die Seite ohne Schließen verlassen wird)
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {}
    show(k);
    if (!dlg.open) dlg.showModal();
  }

  prev.addEventListener("click", () => show(i - 1));
  next.addEventListener("click", () => (i === STEPS.length - 1 ? dlg.close() : show(i + 1)));
  document.getElementById("tutClose").addEventListener("click", () => dlg.close());
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(i + 1);
    else if (e.key === "ArrowLeft") show(i - 1);
  });
  // Wischen auf dem Handy
  let x0 = null;
  fig.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  fig.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  // Bilder vorladen
  STEPS.flatMap((s) => s.img).forEach((f) => (new Image().src = IMG + f));

  let seen = false;
  try {
    seen = !!localStorage.getItem(SEEN_KEY);
  } catch {}
  if (!seen) setTimeout(() => open(0), 600);

  return { open };
}
