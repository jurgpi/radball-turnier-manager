<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// Stand alle 5 Sekunden auffrischen (Verbindung, offene Änderungen)
	onMount(() => {
		const t = setInterval(() => void invalidateAll(), 5000);
		return () => clearInterval(t);
	});
	const zeit = (ms: number) => (ms ? new Date(ms).toLocaleTimeString('de-AT', { timeZone: 'Europe/Vienna' }) : '–');
	const datum = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
	const haupt = $derived(data.adressen[0]?.adresse ?? '');
</script>

<svelte:head><title>Hallen-Laptop · Radball Turniermanager</title></svelte:head>

<div class="page">
	<div class="bar">
		<h1>Hallen-Laptop</h1>
		<span class="sp"></span>
		{#if data.online}<span class="pill l">mit dem Server verbunden</span>{:else}<span class="pill x">ohne Server – Spielbetrieb läuft hier weiter</span>{/if}
	</div>

	<section class="panel">
		<h2>Verbindung</h2>
		<div class="row"><span>Server</span><code>{data.server}</code></div>
		<div class="row"><span>Letzter Abgleich</span><span>{zeit(data.letzterAbgleich)}</span></div>
		<div class="row"><span>In der Halle geändert, noch nicht übertragen</span><b>{data.offen} {data.offen === 1 ? 'Spiel' : 'Spiele'}</b></div>
		{#if !data.online && data.fehler}<p class="note">Grund: {data.fehler}. Sobald der Server erreichbar ist, überträgt der Laptop alles von selbst.</p>{/if}
	</section>

	<section class="panel">
		<h2>Geräte im Hallen-WLAN</h2>
		<p class="sub">Tablet (Wettkampfgericht), Anzeigetafel und Infoscreen müssen im selben WLAN sein und diese Adresse öffnen – oder den QR-Code scannen.</p>
		{#if data.adressen.length}
			<div class="adressen">
				{#each data.adressen as a (a.ip)}
					<div class="adresse">
						<div class="qr">{@html a.qr}</div>
						<b>{a.adresse}</b>
						<small>{a.name}</small>
					</div>
				{/each}
			</div>
			{#if data.adressen.length > 1}<p class="note">Mehrere Adressen: die nehmen, die zum Hallen-WLAN gehört (meist 192.168.…).</p>{/if}
		{:else}
			<p class="err">Kein Netzwerk gefunden. Laptop mit dem Hallen-WLAN oder dem Router verbinden.</p>
		{/if}
	</section>

	<section class="panel">
		<h2>Runden</h2>
		{#each data.runden as r (r.id)}
			<div class="runde">
				<span><b>{rundenTitel(r)}</b><small>{r.bewerb} · {datum(r.datum)}</small></span>
				<span class="links">
					<a class="btn sm" href="{haupt}/runden/{r.id}/gericht" target="_blank" rel="noopener">Wettkampfgericht</a>
					<a class="btn sm" href="{haupt}/runden/{r.id}/tafel" target="_blank" rel="noopener">Anzeigetafel</a>
					<a class="btn sm" href="{haupt}/runden/{r.id}/info" target="_blank" rel="noopener">Infoscreen</a>
					<a class="btn sm" href="{data.server}/runden/{r.id}/fan" target="_blank" rel="noopener">Fan-App (Server)</a>
				</span>
			</div>
		{:else}
			<p class="sub">Noch keine Daten vom Server – sobald der Laptop verbunden ist, erscheinen hier die Runden.</p>
		{/each}
	</section>
</div>

<style>
	.sp { flex: 1; }
	code { font-family: var(--mono); }
	.adressen { display: flex; flex-wrap: wrap; gap: 18px; }
	.adresse { display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.adresse b { font-family: var(--mono); font-size: 18px; }
	.adresse small { color: var(--grau); }
	.qr { width: 170px; background: #fff; border-radius: 8px; padding: 6px; }
	.qr :global(svg) { width: 100%; height: auto; display: block; }
	.runde { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding: 8px 0; }
	.runde > span:first-child { display: flex; flex-direction: column; }
	.runde small { color: var(--grau); }
	.links { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
