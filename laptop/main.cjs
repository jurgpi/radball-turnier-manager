// Radball Hallen-Laptop – Windows-Programm (Electron).
// Startet den Hallen-Server (dieselbe App wie am Server, Betriebsart „halle“) und zeigt die Übersicht /halle.
// Einstellungen (Server-Adresse, Sync-Schlüssel, Port) liegen im Benutzerordner, ebenso die Datenbank.
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { pathToFileURL } = require('node:url');

const EINSTELLUNGEN = path.join(app.getPath('userData'), 'einstellungen.json');
const DATEN = path.join(app.getPath('userData'), 'daten');
const STANDARD = { serverUrl: 'https://turnier-manager-dev.rv-sulz.at', syncToken: '', port: 3000 };

function lesen() {
	try {
		return { ...STANDARD, ...JSON.parse(fs.readFileSync(EINSTELLUNGEN, 'utf8')) };
	} catch {
		return { ...STANDARD };
	}
}
const vollstaendig = (e) => /^https?:\/\/\S+$/.test(e.serverUrl) && String(e.syncToken).length >= 24 && Number.isInteger(e.port);

/** Ist der Port frei? (sonst läuft das Programm vielleicht schon oder ein anderes belegt ihn) */
function portFrei(port) {
	return new Promise((ok) => {
		const s = net.createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true)));
		s.listen(port, '0.0.0.0');
	});
}

let fenster = null;
let serverLaeuft = false;

async function serverStarten(e) {
	if (serverLaeuft) return;
	if (!(await portFrei(e.port))) {
		dialog.showErrorBox('Port belegt', `Port ${e.port} ist schon belegt. Läuft der Hallen-Laptop bereits? Sonst in den Einstellungen einen anderen Port wählen.`);
		return einstellungenZeigen();
	}
	// Ordner mit der gebauten App: im installierten Programm unter resources/server, beim Entwickeln ../app
	const ordner = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(__dirname, '..', 'app');
	fs.mkdirSync(DATEN, { recursive: true });
	Object.assign(process.env, {
		MODUS: 'halle',
		SERVER_URL: e.serverUrl.replace(/\/+$/, ''),
		SYNC_TOKEN: e.syncToken,
		DATABASE_URL: DATEN,
		SEED_DEMO: '0',
		PORT: String(e.port),
		HOST: '0.0.0.0', // auch für Tablet, Anzeigetafel und Infoscreen im Hallen-WLAN erreichbar
		NODE_ENV: 'production'
	});
	process.chdir(ordner); // Migrationen liegen relativ zum Arbeitsordner (./drizzle)
	await import(pathToFileURL(path.join(ordner, 'build', 'index.js')).href);
	serverLaeuft = true;
}

function hauptfenster(e) {
	if (fenster && !fenster.isDestroyed()) return fenster.focus();
	fenster = new BrowserWindow({ width: 1200, height: 860, title: 'Radball Hallen-Laptop', icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { contextIsolation: true } });
	const eigene = `http://localhost:${e.port}`;
	// Links nach außen (andere Geräte-Adressen, Server, Fan-App) im normalen Browser öffnen
	fenster.webContents.setWindowOpenHandler(({ url }) => {
		void shell.openExternal(url);
		return { action: 'deny' };
	});
	fenster.webContents.on('will-navigate', (ev, url) => {
		if (!url.startsWith(eigene)) {
			ev.preventDefault();
			void shell.openExternal(url);
		}
	});
	// kurz warten, bis der Server lauscht
	const laden = (versuch = 0) =>
		fenster.loadURL(`${eigene}/halle`).catch(() => (versuch < 40 ? setTimeout(() => laden(versuch + 1), 250) : null));
	laden();
}

function einstellungenZeigen() {
	const w = new BrowserWindow({
		width: 620,
		height: 640,
		title: 'Einstellungen – Radball Hallen-Laptop',
		resizable: false,
		parent: fenster ?? undefined,
		modal: !!fenster,
		webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true }
	});
	w.setMenu(null);
	void w.loadFile(path.join(__dirname, 'einstellungen.html'));
}

ipcMain.handle('einstellungen:lesen', () => ({ ...lesen(), datenOrdner: DATEN }));
ipcMain.handle('einstellungen:speichern', async (_ev, neu) => {
	const e = { serverUrl: String(neu.serverUrl).trim(), syncToken: String(neu.syncToken).trim(), port: Number(neu.port) };
	if (!vollstaendig(e)) return 'Bitte Server-Adresse (https://…), Sync-Schlüssel (mind. 24 Zeichen) und Port angeben.';
	fs.mkdirSync(path.dirname(EINSTELLUNGEN), { recursive: true });
	fs.writeFileSync(EINSTELLUNGEN, JSON.stringify(e, null, 2));
	// Server-Einstellungen gelten erst nach einem Neustart des Programms
	if (serverLaeuft) {
		app.relaunch();
		app.exit(0);
	} else {
		for (const w of BrowserWindow.getAllWindows()) w.close();
		await start();
	}
	return null;
});

function menue() {
	Menu.setApplicationMenu(
		Menu.buildFromTemplate([
			{
				label: 'Hallen-Laptop',
				submenu: [
					{ label: 'Übersicht', click: () => hauptfenster(lesen()) },
					{ label: 'Einstellungen …', click: einstellungenZeigen },
					{ label: 'Daten-Ordner öffnen', click: () => shell.openPath(DATEN) },
					{ type: 'separator' },
					{ label: 'Beenden', role: 'quit' }
				]
			},
			{ label: 'Ansicht', submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' }] }
		])
	);
}

async function start() {
	const e = lesen();
	if (!vollstaendig(e)) return einstellungenZeigen();
	try {
		await serverStarten(e);
		if (serverLaeuft) hauptfenster(e);
	} catch (err) {
		dialog.showErrorBox('Hallen-Server startet nicht', String(err?.stack ?? err));
	}
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on('second-instance', () => hauptfenster(lesen()));
	app.whenReady().then(() => {
		menue();
		void start();
	});
	// Der Server soll weiterlaufen, solange das Programm offen ist – auch wenn das Fenster zu ist, beendet erst „Beenden“.
	app.on('window-all-closed', () => {
		if (!serverLaeuft) app.quit();
	});
	app.on('activate', () => hauptfenster(lesen()));
}
