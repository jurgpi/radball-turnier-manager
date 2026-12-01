// Brücke zwischen Einstellungs-Fenster und Programm (nur diese zwei Funktionen sind erreichbar).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hallenLaptop', {
	lesen: () => ipcRenderer.invoke('einstellungen:lesen'),
	speichern: (e) => ipcRenderer.invoke('einstellungen:speichern', e)
});
