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
		<a href="/" class="marke">Radball Turniermanager</a>
		<span class="pill d">Entwicklungsstand</span>
		{#if b}<a class="pill n versionlink" href="/version" title="Version und Änderungen">v{VERSION.nummer}</a>{/if}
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
		border-bottom: 1px solid var(--line);
	}
	.kopf { flex-wrap: wrap; }
	.sp { flex: 1; }
	.wer { display: flex; flex-direction: column; line-height: 1.15; font-weight: 600; font-size: 14px; }
	.wer small { color: var(--grau); font-weight: 400; font-size: 12px; }
	.versionlink { text-decoration: none; }
	.version-ecke {
		position: fixed;
		right: 4px;
		bottom: max(1px, env(safe-area-inset-bottom));
		z-index: 50;
		font: 500 10px/1 var(--mono);
		color: #8a94a8;
		opacity: 0.6;
		pointer-events: none;
		user-select: none;
	}
	@media print { .version-ecke { display: none; } }
	.marke {
		font-family: var(--display);
		font-weight: 800;
		font-size: 24px;
		color: var(--fg);
		text-decoration: none;
	}
</style>
