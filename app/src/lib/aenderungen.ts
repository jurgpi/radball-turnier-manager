// Änderungsliste je Version (neueste zuerst). Bei jedem Ausrollen: Version in package.json erhöhen
// und hier oben einen Eintrag ergänzen – ein Test prüft, dass beides zusammenpasst.
// Schema: Hauptversion.Neue Funktion.Korrektur (0.x = Entwicklungsstand vor dem ersten echten Turnier).

export type Aenderung = { version: string; datum: string; titel: string; punkte: string[] };

export const AENDERUNGEN: Aenderung[] = [
	{
		version: '0.19.0',
		datum: '2026-12-30',
		titel: 'Plakate fürs Grümpelturnier',
		punkte: [
			'Druck: Plakat „Spielplan“ im Querformat mit Vereinslogo, laufender Nummer, Kategorien und QR-Code',
			'Druck: Plakat „Die Gruppen“ mit allen Mannschaften und automatisch erstelltem Text „So wird gespielt“'
		]
	},
	{
		version: '0.18.0',
		datum: '2026-12-30',
		titel: 'Grümpelturnier',
		punkte: [
			'Neue Turnierart „Grümpelturnier“: Kategorien mit eigenen Gruppen, Startzeit und Finalrunde (Viertelfinale, Halbfinale oder Platzierungsspiele)',
			'K.-o.-Spiele füllen sich nach den Ergebnissen selbst; bei völligem Gleichstand legt der Kommissär die Mannschaft fest',
			'Eine Spielzeit ohne Halbzeit; K.-o.-Spiele bei Gleichstand mit Golden Goal und danach 4-Meter-Schießen',
			'Zeitplan mischt die Kategorien, Finali am Schluss; Zeiten stimmen auch nach Mitternacht',
			'Der Radball-Cup bleibt unverändert'
		]
	},
	{
		version: '0.17.0',
		datum: '2026-12-22',
		titel: 'Einladungslinks',
		punkte: [
			'Benutzer: Einladungslink mit Rolle erstellen und per WhatsApp, E-Mail oder Teilen verschicken; die Person meldet sich mit Google an und ist eingetragen',
			'Jeder Link gilt für eine Person und 1, 7 oder 30 Tage; offene Einladungen lassen sich zurückziehen',
			'Keine Links für die Administration; bestehende Rollen und Sperren bleiben unverändert'
		]
	},
	{
		version: '0.16.0',
		datum: '2026-12-22',
		titel: 'Verwaltung und Fan-App aufgefrischt',
		punkte: [
			'Verwaltung: gleiche Reiter auf allen Seiten einer Runde, blauer Kopf, Startseite führt direkt zu den Runden',
			'Planung: Gruppenkarten zeigen zuerst die Mannschaften, Spielzeiten sind aufklappbar; vor dem Löschen einer Gruppe wird nachgefragt',
			'Tabellen: Tore und Punkte sind nicht mehr abgeschnitten, der erste Platz ist hervorgehoben',
			'Turnierleitung: Spielstand im Stil der Anzeigetafel; Spielplan mit Gruppenfarben',
			'Fan-App: laufende Spiele im Stil der Anzeigetafel, Mannschaften mit vollem Namen untereinander, einheitliche Symbole'
		]
	},
	{
		version: '0.15.0',
		datum: '2026-12-01',
		titel: 'Erinnerungen und Installer zum Herunterladen',
		punkte: [
			'Fan-App: Erinnerung 10 Minuten vor dem Spiel der Lieblingsmannschaft, auch bei geschlossener App (Web Push; am iPhone, wenn die App am Home-Bildschirm liegt)',
			'Der Server prüft jede Minute die Spiele des heutigen Turniertags samt Verspätung und schickt je Gerät und Spiel eine Erinnerung',
			'Installer des Hallen-Laptops wird bei jedem Versions-Tag auf GitHub gebaut; Download unter Version → Herunterladen'
		]
	},
	{
		version: '0.14.0',
		datum: '2026-12-01',
		titel: 'Turnierleitung und stabiler Zeitplan',
		punkte: [
			'Turnierleitungs-Übersicht: alle Felder mit laufendem Spiel, Uhr, Verzug und nächsten Spielen, Fortschritt je Gruppe, letzte Ereignisse, „Plan an Verspätung anpassen“',
			'Von Hand angepasste Reihenfolge im Zeitplan bleibt bei Änderungen an Beginn, Pausen und Spielzeiten erhalten; nur neue Spiele, Feldanzahl, Feld einer Gruppe, Wechsel und Gruppenreihenfolge planen neu (mit Hinweis)',
			'Zeitplan-Seite: Hinweis „Reihenfolge von Hand angepasst“ und Knopf „Automatisch neu planen“'
		]
	},
	{
		version: '0.13.0',
		datum: '2026-12-01',
		titel: 'Gesamtwertung über die Runden',
		punkte: [
			'Punkte und Tore einer Gruppe werden über die Runden zusammengezählt, solange die Gruppe gleich zusammengesetzt ist; bei neuer Zusammensetzung beginnt die Wertung neu',
			'Tabellen-Seite: Umschalter „Diese Runde“ / „Gesamtwertung“; Ergebnisliste (Druck) wahlweise mit Gesamtwertung; Fan-App zeigt sie im Reiter „Turnier“',
			'Planung: Mannschaften mit gleichem Namen werden im Bewerb wiederverwendet statt doppelt angelegt'
		]
	},
	{
		version: '0.12.0',
		datum: '2026-12-01',
		titel: 'Hallen-Laptop, Stufe 4: Windows-Programm',
		punkte: [
			'Windows-Programm „Radball Hallen-Laptop“ mit Installer, Einstellungen (Server, Sync-Schlüssel, Port) und Start-Symbol',
			'Übersicht /halle am Laptop: Verbindung, offene Änderungen, Adressen für die Geräte im Hallen-WLAN mit QR-Code, Links je Runde',
			'Skript für den Sync-Schlüssel (Azure-Secret und Datei für den Laptop)',
			'Fan-App: Ergebnisse je Gruppe im Reiter „Turnier“; Leiste am iPhone etwas tiefer'
		]
	},
	{
		version: '0.11.2',
		datum: '2026-12-01',
		titel: 'Fan-App am iPhone',
		punkte: [
			'Navigationsleiste hält Abstand zum Wischbalken (iPhone-Home-Indikator), auch in der installierten App',
			'Versionsangabe in der Fan-App über der Leiste statt darauf'
		]
	},
	{
		version: '0.11.1',
		datum: '2026-12-01',
		titel: 'Knöpfe einheitlich',
		punkte: ['Beschriftung aller Knöpfe mittig (u. a. Tor, Anpfiff, Strafen am Wettkampfgericht)']
	},
	{
		version: '0.11.0',
		datum: '2026-12-01',
		titel: 'Hallen-Laptop, Stufe 3: Notfall-Anmeldung mit PIN',
		punkte: [
			'Administration setzt je Rolle eine PIN (Wettkampfgericht, Kommissär, Turnierleitung; nicht Administration)',
			'Am Hallen-Laptop: Name, Rolle und PIN – funktioniert auch ohne Internet, gilt einen Turniertag',
			'Nach 5 falschen PINs 10 Minuten Sperre; PIN ändern oder löschen beendet bestehende PIN-Anmeldungen',
			'Im Protokoll steht „Name (PIN)“'
		]
	},
	{
		version: '0.10.0',
		datum: '2026-12-01',
		titel: 'Hallen-Laptop, Stufe 2: ohne Internet',
		punkte: [
			'Ohne Internet läuft der Spielbetrieb am Laptop weiter (Uhr, Tore, Strafen, Ergebnisse, Streichen, Nichtantreten); der Laptop führt dann die Uhr',
			'Sobald der Server erreichbar ist, überträgt der Laptop die geänderten Spiele und Protokolleinträge und übernimmt danach wieder den Stand des Servers',
			'Je Spiel gewinnt der Stand aus der Halle; wurde es inzwischen auch online geändert, steht ein Konflikt im Protokoll',
			'Hinweis am Wettkampfgericht, solange der Laptop ohne Server arbeitet',
			'Änderungszähler je Spiel in der Datenbank'
		]
	},
	{
		version: '0.9.0',
		datum: '2026-12-01',
		titel: 'Hallen-Laptop, Stufe 1: Spiegel',
		punkte: [
			'Hallen-Laptop (MODUS=halle) spiegelt den Server laufend und hört bei offenen Runden live mit (Stand, Halbzeit- und Endsignale)',
			'Eingaben am Laptop gehen im Namen der angemeldeten Person an den Server; der Server prüft Rolle und protokolliert',
			'Anmeldung am Laptop über den Server (Google), danach 30 Tage gültig',
			'Uhren am Laptop laufen in Serverzeit; Abgleich nur mit Sync-Schlüssel'
		]
	},
	{
		version: '0.8.1',
		datum: '2026-11-30',
		titel: 'Anzeigetafel ruhiger',
		punkte: [
			'Feldwahl, Ton-Knopf und Mauszeiger erscheinen nur, wenn die Maus bewegt wird, und verschwinden nach 3 Sekunden',
			'Bei Verbindungsverlust bleibt die Anzeige mit rotem Punkt sichtbar'
		]
	},
	{
		version: '0.8.0',
		datum: '2026-11-30',
		titel: 'Versionierung',
		punkte: [
			'Versionsnummer, Commit und Build-Zeit klein rechts unten auf allen Bildschirmen',
			'Seite „Version“ in der Verwaltung mit allen Änderungen',
			'/api/version zeigt, welche Version läuft'
		]
	},
	{
		version: '0.7.0',
		datum: '2026-11-30',
		titel: 'Infoscreen und Fan-App',
		punkte: [
			'Infoscreen: Live, Gruppen, nächste Spiele, automatisch durchschalten, Präsentationsmodus',
			'Fan-App: Favoriten, Live, Zeitplan, Turnier; installierbar, letzter Stand ohne Netz',
			'QR-Codes auf Druckbögen, Infoscreen und Anzeigetafel führen zur Fan-App',
			'Eigenes App-Symbol'
		]
	},
	{
		version: '0.6.0',
		datum: '2026-11-30',
		titel: 'Druck',
		punkte: ['Spielbogen, Aushang, Mannschaftsplan, Ergebnisliste, QR-Aushang (A4, auch als PDF)', 'Tabellen-Seite aktualisiert sich selbst']
	},
	{
		version: '0.5.1',
		datum: '2026-11-30',
		titel: 'Korrektur Wettkampfgericht',
		punkte: ['Sonderfall (streichen, nicht angetreten) steht beim aktuellen Spiel, Rückfrage mit Ja/Nein']
	},
	{
		version: '0.5.0',
		datum: '2026-11-30',
		titel: 'Korrekturen',
		punkte: ['Spiel streichen, Nichtantreten, Disqualifikation – jeweils aufhebbar und protokolliert']
	},
	{
		version: '0.4.0',
		datum: '2026-11-30',
		titel: 'Zeitplan',
		punkte: ['Prognose aus Anpfiff, Abpfiff und laufender Uhr', 'Spiele verschieben, Plan an Verspätung anpassen']
	},
	{
		version: '0.3.0',
		datum: '2026-11-30',
		titel: 'Anmeldung',
		punkte: ['Google-Anmeldung, Rollen, Benutzerverwaltung, Änderungsprotokoll']
	},
	{
		version: '0.2.0',
		datum: '2026-11-30',
		titel: 'Wettkampfgericht live',
		punkte: ['Spieluhr auf dem Server, Tore, Strafen, Hupe', 'Anzeigetafel für Beamer/TV']
	},
	{
		version: '0.1.0',
		datum: '2026-11-30',
		titel: 'Grundgerüst',
		punkte: ['Bewerbe, Runden, Gruppen, Spielplan, Zeitplan, Tabellen', 'Betrieb auf Azure mit PostgreSQL']
	}
];
