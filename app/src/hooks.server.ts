import type { HandleServerError } from '@sveltejs/kit/hooks';

// Unerwartete Fehler ins Server-Protokoll schreiben (lokal: Konsole, auf Azure: Log Analytics).
// Nach außen geht nur eine allgemeine Meldung, keine Details. Erwartete Fehler (404 usw.) behalten ihre Meldung.
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	console.error(`[Fehler] ${event.request.method} ${event.url.pathname}`, error);
	return { message: 'Es ist ein Fehler aufgetreten.' };
};
