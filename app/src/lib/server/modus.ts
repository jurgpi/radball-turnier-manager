// Betriebsart: „server“ (Azure, die Zentrale) oder „halle“ (Hallen-Laptop, spiegelt den Server und leitet Eingaben weiter).
// Hallen-Laptop: MODUS=halle, SERVER_URL=https://turnier-manager-dev.rv-sulz.at, SYNC_TOKEN=<gleicher Schlüssel wie am Server>

export const istHalle = () => process.env.MODUS === 'halle';
export const serverUrl = () => (process.env.SERVER_URL ?? '').replace(/\/+$/, '');
export const syncToken = () => process.env.SYNC_TOKEN ?? '';

/** Unterschied Serveruhr − eigene Uhr in ms (am Laptop beim Abgleich gemessen, am Server 0). */
let versatz = 0;
export const setzeZeitVersatz = (ms: number) => (versatz = ms);
/** „Jetzt“ in Serverzeit – damit die Spieluhren am Laptop exakt wie am Server laufen. */
export const jetzt = () => Date.now() + versatz;

/** Laptop: ist der Server gerade erreichbar? (Am Server immer true.) Ohne Server arbeitet der Laptop selbstständig. */
let online = true;
export const istOnline = () => !istHalle() || online;
export const setzeOnline = (wert: boolean) => (online = wert);
