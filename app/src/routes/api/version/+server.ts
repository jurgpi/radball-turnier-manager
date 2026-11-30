// Welche Version läuft gerade? (für Kontrolle nach dem Ausrollen, ohne Anmeldung)
import { json } from '@sveltejs/kit';
import { VERSION } from '#lib/version.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(VERSION, { headers: { 'cache-control': 'no-store' } });
