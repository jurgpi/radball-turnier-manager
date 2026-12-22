<script lang="ts">
	import '../app.css';
	import type { LayoutProps } from './$types';

	import { darf, ROLLEN, istRolle } from '#lib/rollen.ts';
	import { VERSION, versionKurz } from '#lib/version.ts';

	let { children, data }: LayoutProps = $props();
	const b = $derived(data.benutzer);
	const buildZeit = new Date(VERSION.build).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Vienna' });
</script>

<svelte:head>
	<link rel="icon" href="/icon.svg" type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/icon-192.png" />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap"
	/>
	<title>Radball Turniermanager</title>
</svelte:head>

<div class="wrap">
	<header class="kopf">
		<a href="/" class="marke"><img src="/icon.svg" alt="" width="34" height="34" />Radball Turniermanager</a>
		<span class="pill stand">Entwicklungsstand</span>
		{#if b}<a class="versionlink" href="/version" title="Version und Änderungen">v{VERSION.nummer}</a>{/if}
		<span class="sp"></span>
		{#if b}
			{#if darf(b.rolle, 'verwaltung')}
				<a class="btn sm" href="/benutzer">Benutzer</a>
				<a class="btn sm" href="/protokoll">Protokoll</a>
			{/if}
			<span class="wer">{b.name}<small>{istRolle(b.rolle) ? ROLLEN[b.rolle] : b.rolle}</small></span>
			<form method="POST" action="/logout"><button class="sm">Abmelden</button></form>
		{:else}
			<a class="btn sm" href="/login">Anmelden</a>
		{/if}
	</header>
	{@render children()}
</div>
<!-- Version ganz klein rechts unten auf allen Bildschirmen (nicht im Druck) -->
<span class="version-ecke" title="Radball Turniermanager {versionKurz()} · gebaut {buildZeit}">{versionKurz()}</span>

<style>
	.kopf {
		display: flex;
		align-items: center;
		gap: 12px;
		padding-block: 12px;
		flex-wrap: wrap;
		color: #fff;
		background: var(--band);
		/* Band über die ganze Fensterbreite, Inhalt bleibt in der Spalte */
		box-shadow: 0 0 0 100vmax var(--band);
		clip-path: inset(0 -100vmax);
	}
	.kopf :global(.btn), .kopf button { background: transparent; border-color: rgb(255 255 255 / 0.35); color: #fff; }
	.kopf :global(.btn:hover), .kopf button:hover { background: rgb(255 255 255 / 0.12); border-color: #fff; }
	.kopf :global(:focus-visible) { outline-color: #f2b33d; }
	.stand { background: #f2b33d; color: #0c1e44; }
	.sp { flex: 1; }
	.wer { display: flex; flex-direction: column; line-height: 1.15; font-weight: 600; font-size: 14px; }
	.wer small { color: #cfe0fb; font-weight: 400; font-size: 12px; }
	.versionlink { color: #cfe0fb; font-size: 13px; font-weight: 500; text-decoration: none; }
	.versionlink:hover { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
	.version-ecke {
		position: fixed;
		right: 4px;
		bottom: max(1px, env(safe-area-inset-bottom));
		z-index: 50;
		font: 500 10px/1 var(--mono);
		color: #8a94a8;
		opacity: 0.8;
		pointer-events: none;
		user-select: none;
	}
	@media print { .version-ecke { display: none; } }
	.marke {
		font-family: var(--display);
		font-weight: 800;
		font-size: 26px;
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: #fff;
		text-decoration: none;
	}
	.marke img { border-radius: 9px; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.3); }
	@media (max-width: 600px) { .stand, .wer { display: none; } .marke { font-size: 22px; } .kopf { row-gap: 8px; } .kopf .sp { flex-basis: 100%; height: 0; margin-top: -8px; } }
</style>
