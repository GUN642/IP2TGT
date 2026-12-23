# Changelog

Alle Änderungen an IP2TGT. Die App zeigt nach einem Update einmalig die Neuerungen an; der vollständige Changelog ist in der App über die Versionsnummer oben im Planungspanel oder „📋 Changelog“ erreichbar.

## v45 – Briefing-Übersicht mit Luftbild (2026-12-23)

- Briefing-Paket: Die Übersicht zeigt IP, Landezonen, Anflug- und Abflugwege jetzt auf dem Satelliten-/Luftbild (GIS-Portal bzw. Google) statt auf weißem Grund, mit Maßstab und Nordpfeil. Beschriftungen verdecken die Routen nicht mehr.

## v44 – LZ-Prüfung, Sicht auf die LZ, Missionen, Briefing-Paket (2026-12-23)

- 🔍 LZ prüfen (in jeder LZ-Karte): Hangneigung und Hangrichtung, Platz für das Muster im LZ-Durchmesser, nächstes Hindernis, freie An- und Abflugsektoren als Rose sowie die günstigsten Kurse. Der LZ-Durchmesser lässt sich dort direkt ändern.
- Sicht auf die LZ: berechnet, ab wo die LZ aus dem Cockpit durchgehend zu sehen ist und was sie davor verdeckt (Gelände, Wald, Gebäude) – im Höhenprofil als grün/roter Balken, auf der Zeitleiste als Marke „SICHT“ und in der LZ-Prüfung mit Vergleich bei 100 ft mehr Höhe.
- 📁 Missionen speichern / laden (oben im Panel): Planungen unter einem Namen im Browser ablegen, als Datei exportieren und auf einem anderen PC importieren – ohne Server und ohne Link.
- 📑 Briefing-Paket (PDF) (unten im Panel): Übersicht mit Zeiten, Reihenfolge und Hinweisen, dazu Approach Plate und LZ-Blatt (Höhenprofil, Sektoren, LZ-Prüfung) für jeden Anflug; einzelne Seiten abwählbar.

## v43 – Höhenprofil als Seitenansicht (2026-12-15)

- Neu: Höhenprofil als Seitenansicht (⛰ Profil in der Steuerleiste, Taste G). Es zeigt Gelände, Hindernisse nach Art (Gebäude, Bäume/Wald, Masten/Türme, Leitungen), die geplante Flughöhe, IP, LZ und die aktuelle Position, dazu Höhe und Abstand über Grund bzw. Hindernis.

## v42 – Video-Aufnahme wieder in Echtzeit (2026-12-15)

- Video-Aufnahme wieder wie vor v41: Aufnahme in Echtzeit, ohne langes Rendern und Puffern.

## v41 – Hochauflösendes, flüssiges Video; Google-Luftbild wählbar (2026-12-15)

- Video-Aufnahme neu: Der Anflug wird Bild für Bild gerendert – bis 2560 px Breite, gleichmäßig 30 fps, kein Ruckeln mehr. Vor jedem Bild wird auf die Luftbild- und 3D-Kacheln gewartet, mit höherer Kachelauflösung als am Bildschirm. Fortschritt mit Restzeit; Abbrechen mit dem Knopf, V oder Esc.
- Google-Satellitenbilder sind weiterhin wählbar: unter Einstellungen → Luftbild (Automatisch / Intranet-WMS / Google), in der Kartenauswahl über das Layer-Menü (die Wahl bleibt gespeichert) und für die Approach Plate als eigener Hintergrund „Luftbild Google“ neben „Luftbild Intranet-WMS“.

## v40 – GIS-Portal-Luftbilder voreingestellt (2026-12-10)

- Luftbilder aus dem GIS-Portal sind jetzt fest voreingestellt – nichts mehr eintragen. Luftbild „Automatisch“ (neuer Standard): im Intranet kommen die Luftbilder für 3D-Globus, Kartenauswahl und Approach Plate vom GIS-Portal, außerhalb still von Google.
- Unter Einstellungen → Luftbild lässt sich die Quelle auch fest auf „Intranet-WMS“ oder „Google Satellit“ stellen.

## v39 – Luftbilder aus eigenem WMS (Intranet) (2026-12-10)

- Eigener Luftbilddienst (WMS), z. B. das GIS-Portal im Intranet: unter „🔑 API-Schlüssel & Luftbilddienst“ Adresse und Layer eintragen, dann unter Luftbild „Intranet-WMS“ wählen. Gilt für 3D-Globus, Kartenauswahl und Approach Plate.
- Adresse und Layer bleiben nur in diesem Browser gespeichert und werden nicht in Missions-Links weitergegeben. Ist der Dienst nicht erreichbar (z. B. außerhalb des Intranets), wird automatisch Google verwendet.

## v38 – Anflugreihenfolge, Plate-Darstellung, Überflug von Hindernissen (2026-12-09)

- Neue Anflugreihenfolge am IP unter den Landezonen: Luftfahrzeuge mit ⠿ ziehen oder ▲▼ umsortieren. Standard-Abstand 3 s (einstellbar), je Luftfahrzeug auch ein eigener Abstand zum Vorgänger. Das Feld „IP-Zeit“ je LZ entfällt (bisherige Zeiten werden übernommen).
- Approach Plate: neue Auswahl Darstellung (im Panel und als 👁 im Plate-Fenster) – je Seite festlegen, was gezeichnet wird (andere LZs, Namen, Overshoot headings, Hubschrauber, Hindernisse, Abstandsmaße …). Standard alles an; „Nur eigene LZ“ für viele Luftfahrzeuge.
- Flugprofil: Bäume, Wald, Gebäude, Leitungen und Masten werden nur noch mit ca. 10 ft Abstand überflogen statt in voller Anflughöhe; über Grund bleibt die eingestellte Höhe. Dadurch kein starkes Steigen und Sinken mehr über Waldkanten.

## v37 – Approach-Plate-Knopf gut sichtbar unten (2026-12-07)

- Der Knopf „📄 Approach Plate erstellen“ sitzt jetzt ganz unten im Menü, gelb hervorgehoben und genauso gut erkennbar wie „▶ Anflug starten“.

## v36 – Overpass nur noch über Server in Deutschland/EU (2026-12-04)

- Datenschutz/OPSEC: OSM-Abfragen (Hindernisse, Gebäude) gehen nur noch an Overpass-Server in Deutschland/EU; der russische Ausweichserver (maps.mail.ru) ist entfernt.

## v35 – Hinweis auf Hot LZ (2026-12-04)

- Neu im Planungspanel ganz unten: Hinweis auf Hot LZ, den Hubschrauber-Simulator zum Selberfliegen in Google-3D-Gelände (öffnet in neuem Tab).

## v34 – Betankungssonde der CH-47 auf Tankhöhe (2026-12-04)

- CH-47F: Luftbetankungssonde sitzt jetzt wie bei der MH-47G auf Höhe des rechten Seitentanks (nicht mehr auf Cockpithöhe) und ragt von dort weit über die Nase hinaus.

## v33 – SEQUENCE als Callsigns · Symbole CH-47 und H145M (2026-12-04)

- Approach Plate: SEQUENCE zeigt die Anflugreihenfolge als Callsigns (z. B. „HAWK 11 › HAWK 12 › HAWK 13“) statt nur einer Zahl.
- Hubschraubersymbol CH-47: rote Querstriche wie bei der CH-53 knapp vor Nase und Heck; die gelbe Markierung (Linie, Kreuz, Dreieck, Rechteck) grenzt direkt an die roten Striche.
- Hubschraubersymbol H145M: die gelbe Markierung liegt jetzt über dem Hubschrauber statt unter den Rotorblättern.

## v32 – Overshoot-Pfeile in 3D · TAP ohne Verdeckungen · CH-47 grau (2026-12-04)

- Approach Plate: der Go-around-Pfeil liegt jetzt in der untersten Ebene und verdeckt nichts mehr.
- Approach Plate links: Uhrzeit-/Sonne-/Mond-Kasten, Beschriftungen und Nordpfeil weichen Routen und Landezonen aus (wählen z. B. eine andere Ecke).
- 3D: Solange ein Luftfahrzeug in der LZ steht oder schwebt, zeigt ein Pfeil in seiner Farbe das Overshoot heading (mit Callsign und °M) – fürs Briefing sieht man auf einen Blick, wer wohin abfliegt.
- CH-47F jetzt grau (wie H145M) und mit Luftbetankungssonde vorne rechts wie die MH-47G.

## v31 – Hover pro LZ (2026-12-04)

- Im Hover bleiben ist jetzt pro LZ einstellbar (Häkchen und Hover-Höhe in ft direkt in der LZ-Karte).
- Mit Hover endet der Anflug direkt in der eingestellten Hover-Höhe (statt in 10 ft und anschließendem Steigen); zur Landung weiterhin 10 ft, dann senkrecht aufsetzen.

## v30 – Ground time · Overshoot heading · Hover-Option · Go around auf der TAP (2026-12-04)

- Approach Plate: Datum/Uhrzeit-Feld oben links ist jetzt breit genug (Text lief rechts über den Rand).
- „Bodenzeit“ heißt jetzt Ground time und wird in Sekunden eingegeben; „Abflug °M“ heißt Overshoot heading.
- Approach Plate: Overshoot headings aller anderen Luftfahrzeuge dezent als dünne weiße Pfeile (die eigenen Daten bleiben gelb und dominant).
- Jeder Anflug endet in 10 ft Hover, dann senkrechte Landung. Neu: Im Hover bleiben (Einstellungen) – das Luftfahrzeug landet nicht, sondern hält die eingestellte Hover-Höhe (ft) für die Ground time.
- Approach Plate: großer roter, gebogener Go-around-Pfeil (links oder rechts herum) am Rand des LZ-Details, wählbar unter „Go around (Formation)“; auch im PowerPoint-Export.

## v29 – Kleineres Planungsgebiet · nur Google-Luftbild · Hindernisfreiheit (2026-12-03)

- Planungsgebiet deutlich kleiner: nur noch ±3 km um die Landezone(n); der Routenteil außerhalb wird bei Bedarf online ergänzt.
- Deconfliction: gelb unter 100 m, rot unter 50 m.
- Zügigerer Abflug: kurzes Abheben, Drehen auf den Abflugkurs schon im Steigen, kräftiger beschleunigen.
- Nach dem Abheben läuft jede Maschine 20 s weiter und bleibt dann eingefroren stehen (wird nicht mehr ausgeblendet).
- Neuer Anflug: Hubschrauber des vorherigen Anflugs werden vollständig entfernt.
- Luftbilder ausschließlich von Google-Satellit (3D-Globus, Kartenauswahl und Approach Plate).
- Landeanflug und Abflug halten mindestens 10 m Abstand über Hindernissen (Bäume, Masten, Gebäude); bei Hindernissen direkt an der LZ wird höher geschwebt und senkrecht abgestiegen.

## v28 – Rote Querstriche an großen Hubschraubern (2026-12-03)

- Hubschraubersymbole CH-53 und CH-47 auf der Approach Plate mit den roten Querstrichen über und unter dem Symbol (wie in der CH-53-Vorlage), bei allen Chalk-Nummern.

## v27 – TAP als PowerPoint · Symbole · Maschinen wechseln (2026-12-03)

- Approach Plate als PowerPoint (⬇ PowerPoint): Kopfzeile als Tabelle, Karten als Bilder, alle Linien, Kreise, Beschriftungen und Symbole als einzelne, bearbeitbare Objekte.
- Hubschraubersymbole maßstabsgetreu im LZ-Detail der Plate (Draufsicht in Landerichtung, Chalk-Markierung nach Reihenfolge am IP): CH-53, CH-47 und LUH (H145M); auch die anderen LZs im Ausschnitt.
- Leitungen, Masten und Hindernisse sind auf der Plate jetzt rot eingezeichnet (Hindernisse mit Höhe in ft).
- Mehrere Hubschrauber: alle Rümpfe werden wieder korrekt dargestellt (vorher waren bei den anderen nur die Rotoren zu sehen).
- Während des Anflugs zu jeder Maschine wechseln: Auswahl ◎ in der Steuerleiste, Tab-Taste oder Klick in die Verkehrsbox.
- Hubschrauber werden 10 s nach dem Abheben ausgeblendet; die Kamera fährt dann zur Landezone.
- Neue LZs bekommen standardmäßig 3 s Abstand am IP. Der Anflug in Reihe bis zum IP zählt nicht mehr als Konflikt.
- Musterbezeichnung „CH-53“ statt „CH-53G“.
- Kartenauswahl: Luftbild robuster (Esri → Google → Bing → Esri als Bild) und neue Auswahl „Luftbild (Google)“; auch für die Plate.
- Google 3D: Kacheln werden auch bei schneller Kamerabewegung vollständig nachgeladen, mehr Zwischenspeicher, längeres Warten vor dem Start.

## v26 – Mehrere LZs · Deconfliction · Offline-Gebiet (2026-12-03)

- Mehrere Landezonen mit gemeinsamem IP: je LZ Name, Muster, Callsign, IP-Zeit, Bodenzeit und Abflugkurs; eigene LZ mit ★ wählen.
- Alle Luftfahrzeuge fliegen gleichzeitig im 3D-Anflug, Callsign und Muster stehen über jedem Luftfahrzeug (Taste L blendet sie aus).
- Deconfliction: kleinster Abstand zu jedem anderen Luftfahrzeug und Annäherung an die eigene LZ – im Start-Hinweis, als ⚠ auf der Zeitleiste und live in der Verkehrsbox (Abstand, Uhrzeit-Richtung, Höhe).
- Neue Phasen: SAFE DOWN (Bodenzeit), ABHEBEN mit Pedaldrehung und ABFLUG auf dem geplanten Kurs.
- Approach Plate: auswählbar, welche LZ dargestellt wird; die anderen LZs sind eingezeichnet. Anflugzeit, Sonne und Mond gelten je LZ.
- Cockpitrahmen standardmäßig aus – freie Sicht nach vorne, auch beim Verzögern (unter Daten & Darstellung wieder einschaltbar).
- Planungsgebiet offline speichern: OSM-Gebäude, Hindernisse, Wald sowie Luftbild- und Geländekacheln für das Gebiet einmal laden – Änderungen innerhalb des Gebiets brauchen danach keinen Download mehr.
- Luftbild- und Geländekacheln werden generell im Browser zwischengespeichert (spart Datenvolumen bei langsamer Verbindung).

## v25 – Neuigkeiten-Fenster bleibt offen (2026-11-26)

- Das Neuigkeiten-Fenster bleibt offen, bis es manuell geschlossen wird – es wird nicht mehr durch das automatische Neuladen beim Update weggeklickt.
- Erscheint erst, wenn die App fertig geladen ist; ein Update-Neuladen wartet, solange das Fenster offen ist.

## v24 – Updates kommen sofort an (2026-11-26)

- Die App prüft beim Öffnen (und beim Zurückwechseln in den Tab), ob eine neue Version veröffentlicht ist, und lädt sie automatisch – kein veralteter Stand mehr aus dem Browser-Cache.
- Läuft gerade ein Anflug oder eine Videoaufnahme, wird nicht neu geladen, sondern nur ein Hinweis angezeigt.

## v23 – Neuigkeiten & Changelog (2026-11-26)

- Nach jedem Update erscheint einmalig ein Fenster mit den Neuerungen seit dem letzten Besuch.
- Vollständiger Changelog jederzeit über die Versionsnummer oben im Panel oder „📋 Changelog“ unter Daten & Darstellung.

## v22 – Anflugzeit · Sonne & Mond (2026-11-26)

- Datum und Uhrzeit (Ortszeit oder Zulu) für IP-Überflug oder Landung eingeben – Sonnen- und Mondstand an der LZ werden berechnet.
- Mond: Azimut, Höhe, Richtung zum Kurs, Beleuchtung in %, Phase, Größe und Helligkeit; Sonne: Azimut, Höhe, Richtung.
- Lichtlevel (Tag/Dämmerung/HLL/LLL), Auf-/Untergänge und BMNT/EENT, Himmelsdiagramm mit Blendzone und NVG-Sichtfeld.
- Auswirkungen auf den Anflug im Klartext (z. B. „Sonne von vorne: starke Blendung“).
- Simulation: Blendung bei Sonne von vorne; NVG-Auto-Gain regelt beim Blick in den Mond herunter und dunkelt die Außensicht ab (mit Halo).
- Sonne/Mond auf dem HUD-Kursband, Warnungen, Infobox auf der Approach Plate, Zeit im Missions-Link.

## v21 – Schneller laden (2026-11-12)

- Approach Plate lädt nur noch 2D-Daten (ohne 3D-Aufbau).
- OSM-Abfragen parallel und gestaffelt, 14 Tage Zwischenspeicher im Browser.
- Gebäudehöhen für Cesium ion aus OSM-Grundrissen, kürzeres Warten beim Start.

## v20 – Tutorial (2026-11-11)

- Bebildertes Tutorial beim ersten Start, jederzeit über ? erneut aufrufbar.

## v19 – H145M LUH SOF (2026-10-25)

- Neues Hubschraubermodell H145M LUH SOF mit eigenem Cockpitrahmen.

## v18 – Screenshot, Video & Web-App (2026-10-20)

- HUD-Meldungen PASSING IP X-n und SAFE DOWN.
- Screenshot (S) und Video des gesamten Anflugs (V).
- Luftbild-Fallback in der Kartenauswahl, als Web-App installierbar.

## v17 – Plate-Luftbildquellen (2026-10-19)

- Luftbildquelle der Plate wählbar (Esri, Bing, 3D-Globus) mit Diagnosezeile.
- 3D-Darstellung pausiert, solange die Plate offen ist.

## v16 – Höhenprofil „Konstant über LZ“ (2026-10-19)

- Neues Höhenprofil mit konstanter Höhe über LZ-Elevation; Kartenhintergrund der Plate wählbar.

## v15 – Luftbild-Ersatz (2026-10-19)

- Luftbild über Bing (Cesium ion), wenn der Esri-Server gesperrt ist; leere Kacheln werden erkannt.

## v14 – Plate: Globus-Aufnahme (2026-10-19)

- Ersatz-Luftbild für die Plate als Senkrechtaufnahme aus dem 3D-Globus.

## v13 – Plate-Diagnose (2026-10-19)

- Diagnose der Luftbildquellen, gespiegelte Globus-Kacheln korrigiert.

## v12 – Cesium ion als Standard (2026-10-19)

- Cesium ion ist Standard-Geodatenquelle; Plate-Luftbild über Globus/Bing.

## v11 – Target Approach Plate (2026-10-19)

- Approach Plate nach Vorlage (PNG/PDF), eingebauter Cesium-ion-Token.

## v10 – Einheiten (2026-10-17)

- Höhenregler-Skala korrigiert, globale Umschaltung NM/km.

## v9 – Robustere OSM-Abfragen (2026-10-17)

- OSM-Abfragen robuster, Lade-Ergebnis wird angezeigt.

## v8 – Erste Versionen (2026-10-17)

- Anflugsimulator IP → TGT auf 3D-Gelände mit Luftbild, Cockpit/Außen/LZ-Ansicht, Tag/NVG, HUD.
- Kartenauswahl und GPS-Position für TGT/IP, Hindernisse und Vegetation in 3D, Konturenflug.
- Mobile Darstellung, Datenlücken im Gelände gefüllt, Versionsanzeige.
