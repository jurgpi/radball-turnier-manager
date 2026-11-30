import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Versionsangaben werden beim Bauen fest eingetragen: Nummer aus package.json, Commit aus der
// Umgebung (GitHub Actions → Docker-Build-Argument) oder aus Git, dazu die Build-Zeit.
const paket = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
function commit() {
	if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT.slice(0, 7);
	try {
		const kurz = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
		const geaendert = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() !== '';
		return geaendert ? `${kurz}+` : kurz; // „+“ = lokal mit nicht eingecheckten Änderungen
	} catch {
		return '';
	}
}

export default defineConfig({
	define: {
		__APP_VERSION__: JSON.stringify(paket.version),
		__APP_COMMIT__: JSON.stringify(commit()),
		__APP_BUILD__: JSON.stringify(new Date().toISOString())
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Runes-Modus für das Projekt erzwingen (außer für Bibliotheken).
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Node-Server: läuft gleich auf Azure (Container) und im Windows-Programm des Hallen-Laptops.
			adapter: adapter()
		})
	],
	test: {
		include: ['src/**/*.test.ts']
	}
});
