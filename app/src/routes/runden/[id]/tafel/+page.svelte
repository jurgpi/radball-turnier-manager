<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { anzeige, phasenName, type Phase } from '#lib/domain/uhr.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import { signalTon, tonAktivieren } from '#lib/client/buzzer.ts';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let feld = $state(data.feld);
	let tonAn = $state(false);

	const live = liveVerbindung(data.rundeId, (s) => {
		if (tonAn && s.feld === feld) signalTon(s.art, s.feld);
	});
	const z = live.zustand;
	onMount(() => {
		live.start();
		document.body.classList.add('vollbild');
	});
	onDestroy(() => {
		live.stopp();
		document.body.classList.remove('vollbild');
		clearTimeout(ausblenden);
	});

	// Steuerung (Feld, Ton, Verbindung) und Mauszeiger nur zeigen, wenn jemand die Maus bewegt – sonst ist die Tafel sauber
	let steuerungSichtbar = $state(false);
	let ausblenden: ReturnType<typeof setTimeout> | undefined;
	function zeigeSteuerung() {
		steuerungSichtbar = true;
		clearTimeout(ausblenden);
		ausblenden = setTimeout(() => (steuerungSichtbar = false), 3000);
	}

	const stand = $derived(z.stand);
	const f = $derived(stand?.felder.find((x) => x.feld === feld) ?? null);
	const spiel = $derived(f?.spiel ?? null);
	const uhr = $derived(
		spiel
			? anzeige({ phase: spiel.phase as Phase, gelaufenMs: spiel.gelaufenMs, laeuftSeit: spiel.laeuftSeit, pauseSeit: spiel.pauseSeit, halbzeitMin: spiel.halbzeitMin, pauseMin: spiel.pauseMin, ggMin: spiel.ggMin }, z.jetzt)
			: null
	);
	const letztes = $derived(spiel ? [...(stand?.ereignisse ?? [])].reverse().find((e) => e.spielId === spiel.id) : undefined);
	const band = $derived(z.signale.find((s) => s.feld === feld && s.art !== 'anpfiff' && s.bis > Date.now()) ?? null);
	const tab = $derived(spiel ? (stand?.tabellen[spiel.gruppeId] ?? []) : []);
	const mehrFelder = $derived((stand?.runde.felder ?? 1) > 1);
	const wer = (seite: string) => (seite === 'heim' ? spiel?.heim : spiel?.gast);
</script>

<svelte:window onpointermove={zeigeSteuerung} onpointerdown={zeigeSteuerung} onkeydown={zeigeSteuerung} />

<div class="tafel" class:ruhig={!steuerungSichtbar}>
	{#if band}<div class="blink fc{feld}" role="status">{band.text}</div>{/if}
	<div class="kopf">
		<span>{stand?.runde.bewerb ?? ''} · {stand ? rundenTitel(stand.runde, ' ') : ''}</span>
		<span>{#if mehrFelder}Feld {feld} · {/if}{spiel ? `${spiel.gruppe} · ${spiel.titel}` : ''}</span>
	</div>

	{#if !stand}
		<div class="mitte">Verbinde …</div>
	{:else if !spiel || !uhr}
		<div class="mitte">Alle Spiele beendet</div>
	{:else}
		<div class="haupt">
			<div><div class="team">{spiel.heim}</div><div class="tore">{spiel.toreHeim}</div></div>
			<div>
				<div class="uhr" class:crit={uhr.art === 'spiel' && uhr.restMs <= 10_000}>{uhr.text}</div>
				<div class="ph">{phasenName(spiel)}</div>
			</div>
			<div><div class="team">{spiel.gast}</div><div class="tore">{spiel.toreGast}</div></div>
		</div>
		<div class="letztes">
			{#if spiel.phase === 'geplant'}Anpfiff um {uhrzeit(spiel.prognose)}{:else if spiel.phase === '4m'}4-Meter-Schießen {spiel.viererHeim ?? 0} : {spiel.viererGast ?? 0}{:else if letztes}{letztes.art === 'tor' ? 'Tor für' : letztes.detail + ' ·'} {wer(letztes.seite)}{/if}
		</div>
		<div class="unten">
			{#if tab.length}<div>
				<h3>Tabelle {spiel.gruppe}</h3>
				<table>
					<tbody>
						{#each tab as zeile, i (zeile.name)}<tr><td>{zeile.dq ? "–" : `${i + 1}.`}</td><td>{zeile.name}{#if zeile.dq} (disq.){/if}</td><td class="n">{zeile.spiele}</td><td class="n">{zeile.tore}:{zeile.gegentore}</td><td class="n"><b>{zeile.punkte}</b></td></tr>{/each}
					</tbody>
				</table>
			</div>{/if}
			<div>
				<h3>Nächste Spiele</h3>
				<table>
					<tbody>
						{#each f?.naechste ?? [] as n (n.id)}<tr><td>{uhrzeit(n.prognose)}</td><td>{n.heimKurz} – {n.gastKurz}</td></tr>{:else}<tr><td>–</td></tr>{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}

	<div class="qr"><img src="/runden/{data.rundeId}/qr.svg" alt="QR-Code zur Fan-App" /><span>Live aufs Handy</span></div>
	<div class="steuer" class:sichtbar={steuerungSichtbar || !z.verbunden}>
		{#if mehrFelder}{#each stand?.felder ?? [] as x (x.feld)}<button class:an={feld === x.feld} onclick={() => (feld = x.feld)}>Feld {x.feld}</button>{/each}{/if}
		<button class:an={tonAn} onclick={() => { tonAn = !tonAn; if (tonAn) tonAktivieren(); }}>{tonAn ? 'Ton an' : 'Ton aus'}</button>
		<span class:weg={!z.verbunden} class="punkt" title={z.verbunden ? 'verbunden' : 'keine Verbindung'}></span>
	</div>
</div>

<style>
	:global(body.vollbild .wrap > header) { display: none; }
	:global(body.vollbild) { background: #0c1e44; }
	:global(body.vollbild .wrap) { max-width: none; padding: 0; }
	.tafel { position: relative; min-height: 100vh; background: #0c1e44; color: #fff; padding: clamp(14px, 3vw, 36px); display: flex; flex-direction: column; gap: 20px; }
	.kopf { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; color: #9dbef7; font-size: clamp(13px, 1.4vw, 18px); letter-spacing: 0.08em; text-transform: uppercase; }
	.haupt { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; text-align: center; }
	.team { font-family: var(--display); font-weight: 600; font-size: clamp(24px, 5vw, 56px); line-height: 1.05; }
	.tore { font-family: var(--display); font-weight: 800; font-size: clamp(80px, 17vw, 200px); line-height: 0.95; }
	.uhr { font-family: var(--mono); font-weight: 700; font-size: clamp(40px, 8vw, 96px); color: #f2b33d; font-variant-numeric: tabular-nums; }
	.uhr.crit { color: #ff6b5b; }
	.ph { color: #9dbef7; text-transform: uppercase; letter-spacing: 0.1em; font-size: clamp(13px, 1.6vw, 20px); margin-top: 6px; }
	.letztes { text-align: center; color: #f2b33d; font-size: clamp(16px, 2vw, 24px); min-height: 1.4em; }
	.unten { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 24px; }
	@media (max-width: 760px) { .unten { grid-template-columns: minmax(0, 1fr); } }
	h3 { color: #9dbef7; letter-spacing: 0.08em; text-transform: uppercase; font-size: 16px; margin-bottom: 6px; }
	table { font-size: clamp(14px, 1.6vw, 20px); }
	td { border-color: #2a3f6e; color: #fff; }
	.mitte { font-family: var(--display); font-size: 40px; text-align: center; margin-top: 20vh; }
	.blink { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; font-family: var(--display); font-weight: 800; font-size: clamp(48px, 11vw, 150px); text-transform: uppercase; color: #0c1e44; animation: blink 0.5s steps(2) 8; }
	.fc1 { background: #f2b33d; } .fc2 { background: #4fc3f7; } .fc3 { background: #f48fb1; }
	@keyframes blink { 50% { opacity: 0.25; } }
	@media (prefers-reduced-motion: reduce) { .blink { animation: none; } }
	.qr { position: fixed; left: 12px; bottom: 12px; width: clamp(64px, 7vw, 110px); display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; color: #9dbef7; }
	.qr img { width: 100%; background: #fff; border-radius: 4px; padding: 3px; }
	.steuer { position: fixed; right: 12px; bottom: 14px; display: flex; gap: 6px; align-items: center; opacity: 0; pointer-events: none; transition: opacity 0.3s; }
	.steuer.sichtbar { opacity: 1; pointer-events: auto; }
	.tafel.ruhig { cursor: none; }
	@media (prefers-reduced-motion: reduce) { .steuer { transition: none; } }
	.steuer button { background: #132a5c; color: #fff; border-color: #2a3f6e; }
	.steuer button.an { background: #f2b33d; color: #0c1e44; }
	.punkt { width: 10px; height: 10px; border-radius: 50%; background: #7bd3a0; }
	.punkt.weg { background: #ff6b5b; }
</style>
