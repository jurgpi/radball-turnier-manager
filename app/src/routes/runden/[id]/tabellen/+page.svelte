<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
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
	{#if data.benutzer}<div class="bar"><a href="/runden/{r.id}" class="btn sm">← Planung</a><a href="/runden/{r.id}/spielplan" class="btn sm">Spielplan</a></div>{/if}
	<div class="bar">
		<h1>Tabellen · {r.nr}. Runde {r.ort}</h1>
		<span class="sp"></span>
		<a class="btn" class:p={!data.gesamt} href="?" data-sveltekit-noscroll>Diese Runde</a>
		<a class="btn" class:p={data.gesamt} href="?gesamt=1" data-sveltekit-noscroll>Gesamtwertung nach {r.nr}. Runde</a>
	</div>
	<p class="note">
		{#if data.gesamt}Punkte und Tore über die Runden zusammengezählt – solange eine Gruppe gleich zusammengesetzt war. Wurde sie neu zusammengesetzt, beginnt die Wertung neu.{:else}Nur die Spiele dieser Runde.{/if}
		Wertung 3 / 1 / 0, dann Tordifferenz, dann Tore. Die Seite aktualisiert sich selbst{live.zustand.verbunden ? '' : ' (gerade keine Verbindung)'}.
	</p>
	<div class="grid">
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
						<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="n">Sp</th><th class="n">S</th><th class="n">U</th><th class="n">N</th><th class="n">Tore</th><th class="n">TD</th><th class="n">Pkt</th></tr></thead>
						<tbody>
							{#each g.zeilen as z, i (z.mannschaft)}
								<tr>
									<td>{z.disqualifiziert ? "–" : `${i + 1}.`}</td><td>{z.name}{#if z.disqualifiziert} <span class="pill x">disqualifiziert</span>{/if}</td><td class="n">{z.spiele}</td><td class="n">{z.siege}</td><td class="n">{z.unentschieden}</td><td class="n">{z.niederlagen}</td>
									<td class="n">{z.tore}:{z.gegentore}</td><td class="n">{z.differenz > 0 ? '+' : ''}{z.differenz}</td><td class="n"><b>{z.punkte}</b></td>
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
