import type { HandleServerError } from '@sveltejs/kit';

// Unerwartete Fehler ins Server-Protokoll schreiben (lokal: Konsole, auf Azure: Log Analytics).
// Nach außen geht nur eine allgemeine Meldung, keine Details.
export const handleError: HandleServerError = ({ error, event, status }) => {
	if (status !== 404) console.error(`[Fehler] ${event.request.method} ${event.url.pathname}`, error);
	return { message: status === 404 ? 'Seite nicht gefunden' : 'Es ist ein Fehler aufgetreten.' };
};
