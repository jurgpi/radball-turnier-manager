<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import RundenKopf from '#lib/RundenKopf.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const r = $derived(data.runde);

	// öffentlich (QR-Aushang): bei jeder Änderung neu laden, damit die Tabelle aktuell bleibt
	// svelte-ignore state_referenced_locally
	const live = liveVerbindung(data.runde.id, () => {});
	let zuletzt = 0;
	$effect(() => {
		const t = live.zustand.stand?.serverZeit ?? 0;
		if (zuletzt && t !== zuletzt) void invalidateAll();
		zuletzt = t;
	});
	onMount(() => live.start());
	onDestroy(() => live.stopp());
</script>

<div class="page">
	<RundenKopf runde={r} seite="tabellen" angemeldet={!!data.benutzer} />
	{#if !data.gruempel}<nav class="wahl" aria-label="Wertung">
		<a href="?" aria-current={!data.gesamt ? 'page' : undefined} data-sveltekit-noscroll>Diese Runde</a>
		<a href="?gesamt=1" aria-current={data.gesamt ? 'page' : undefined} data-sveltekit-noscroll>Gesamtwertung</a>
	</nav>{/if}
	<p class="note">
		{#if data.gesamt}Punkte und Tore über die Runden zusammengezählt – solange eine Gruppe gleich zusammengesetzt war. Wurde sie neu zusammengesetzt, beginnt die Wertung neu.{:else if !data.gruempel}Nur die Spiele dieser Runde.{/if}
		Wertung 3 / 1 / 0, dann Tordifferenz, dann Tore. Die Seite aktualisiert sich selbst{live.zustand.verbunden ? '' : ' (gerade keine Verbindung)'}.
	</p>
	{#if data.finalrunden.length}
		<div class="grid">
			{#each data.finalrunden as f (f.id)}
				<div class="panel">
					<h3>{f.name}</h3>
					{#if f.raenge.length}
						<ol class="raenge">{#each f.raenge as x (x.rang)}<li class:erster={x.rang === 1}><span class="rang">{x.rang}.</span><b>{x.name}</b></li>{/each}</ol>
					{/if}
					<div>
						{#each f.spiele as s (s.id)}
							<div class="row ko"><span><small>{s.titel}</small>{s.heim} – {s.gast}</span><b>{s.ergebnis ?? uhrzeit(s.start)}</b></div>
						{/each}
					</div>
				</div>
			{/each}
		</div>
		<h2>Gruppen</h2>
	{/if}
	<div class="grid tabellen">
		{#each data.gruppen as g (g.id)}
			<div class="panel">
				<div class="bar"><h3>{g.name}</h3><span class="sp"></span><span class="pill {g.gespielt === g.spiele && g.spiele ? 'l' : 'n'}">{g.gespielt} / {g.spiele} Spiele</span></div>
				{#if g.gesamt}
					<p class="sub">
						{#if g.gesamt.neu}<span class="pill d">neu zusammengesetzt</span> Wertung beginnt mit dieser Runde.
						{:else if g.gesamt.anzahl === 1}Erste Runde dieser Gruppe.
						{:else}Runden {g.gesamt.abRunde}–{r.nr} zusammen ({g.gesamt.anzahl} Runden).{/if}
					</p>
				{/if}
				<div class="scroll">
					<table>
						<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="n">Sp</th><th class="n neben">S</th><th class="n neben">U</th><th class="n neben">N</th><th class="n">Tore</th><th class="n">TD</th><th class="n">Pkt</th></tr></thead>
						<tbody>
							{#each g.zeilen as z, i (z.mannschaft)}
								<tr class:erster={i === 0 && z.spiele > 0 && !z.disqualifiziert}>
									<td class="rang">{z.disqualifiziert ? "–" : `${i + 1}.`}</td><td class="name">{z.name}{#if z.disqualifiziert} <span class="pill x">disqualifiziert</span>{/if}</td><td class="n">{z.spiele}</td><td class="n neben">{z.siege}</td><td class="n neben">{z.unentschieden}</td><td class="n neben">{z.niederlagen}</td>
									<td class="n">{z.tore}:{z.gegentore}</td><td class="n">{z.differenz > 0 ? '+' : ''}{z.differenz}</td><td class="n pkt">{z.punkte}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#each g.dq as d (d.name)}<p class="note">{d.name} disqualifiziert ({d.modus === "annullieren" ? "alle Spiele annulliert" : "offene Spiele als verloren gewertet"}){d.grund ? `: ${d.grund}` : ""}</p>{/each}
			</div>
		{/each}
	</div>
</div>

<style>
	.raenge { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
	.raenge li { display: flex; gap: 10px; }
	.raenge .erster { color: var(--en); }
	.ko small { display: block; color: var(--grau); }
	.ko b { white-space: nowrap; }
	.wahl { display: inline-flex; align-self: flex-start; padding: 3px; gap: 2px; border-radius: 10px; background: var(--karte); border: 1px solid var(--line-2); }
	.wahl a { padding: 7px 14px; border-radius: 7px; font-size: 14px; font-weight: 600; text-decoration: none; color: var(--grau); transition: background-color 0.15s, color 0.15s; }
	.wahl a:hover { color: var(--fg); }
	.wahl a[aria-current] { background: var(--en); color: var(--on-en); }
	/* breit genug für alle Spalten: Tore und Punkte dürfen nie abgeschnitten sein */
	.tabellen { grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr)); }
	table { font-size: 14.5px; }
	th { letter-spacing: 0.04em; }
	td.rang { width: 1%; color: var(--grau); }
	td.name { font-weight: 500; white-space: normal; }
	td.pkt { font-family: var(--display); font-size: 21px; font-weight: 800; line-height: 1; }
	tr.erster td { background: var(--en-h); }
	tr.erster td.name { font-weight: 700; }
	tr.erster td:first-child { border-radius: 7px 0 0 7px; color: var(--en); font-weight: 700; }
	tr.erster td:last-child { border-radius: 0 7px 7px 0; }
	@media (max-width: 520px) { th, td { padding-inline: 5px; } .neben { display: none; } }
</style>
