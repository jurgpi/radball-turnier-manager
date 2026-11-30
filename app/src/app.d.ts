// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Angemeldet } from '#lib/server/auth.ts';

declare global {
	namespace App {
		interface Locals {
			benutzer: Angemeldet | null;
		}
	}
}

export {};
