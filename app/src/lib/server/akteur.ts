// Wer gerade handelt – pro Anfrage gesetzt (hooks.server.ts), damit jedes Protokoll-Ereignis automatisch den Benutzer kennt.
import { AsyncLocalStorage } from 'node:async_hooks';

export type Akteur = { name: string; rolle: string };
export const SYSTEM: Akteur = { name: 'System', rolle: '' };
export const UHR: Akteur = { name: 'Spieluhr', rolle: 'system' };
export const HALLE: Akteur = { name: 'Hallen-Laptop', rolle: 'system' };

const speicher = new AsyncLocalStorage<Akteur>();
export const alsAkteur = <T>(a: Akteur, fn: () => T) => speicher.run(a, fn);
export const akteur = (): Akteur => speicher.getStore() ?? SYSTEM;
