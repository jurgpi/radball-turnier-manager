<script lang="ts">
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const r = $derived(data.runde);
</script>

<div class="page">
	<div class="bar"><a href="/runden/{r.id}" class="btn sm">← Planung</a><a href="/runden/{r.id}/spielplan" class="btn sm">Spielplan</a></div>
	<h1>Tabellen · {r.nr}. Runde {r.ort}</h1>
	<p class="note">Wertung 3 / 1 / 0, dann Tordifferenz, dann Tore.</p>
	<div class="grid">
		{#each data.gruppen as g (g.id)}
			<div class="panel">
				<div class="bar"><h3>{g.name}</h3><span class="sp"></span><span class="pill {g.gespielt === g.spiele && g.spiele ? 'l' : 'n'}">{g.gespielt} / {g.spiele} Spiele</span></div>
				<div class="scroll">
					<table>
						<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="n">Sp</th><th class="n">S</th><th class="n">U</th><th class="n">N</th><th class="n">Tore</th><th class="n">TD</th><th class="n">Pkt</th></tr></thead>
						<tbody>
							{#each g.zeilen as z, i (z.mannschaft)}
								<tr>
									<td>{i + 1}.</td><td>{z.name}</td><td class="n">{z.spiele}</td><td class="n">{z.siege}</td><td class="n">{z.unentschieden}</td><td class="n">{z.niederlagen}</td>
									<td class="n">{z.tore}:{z.gegentore}</td><td class="n">{z.differenz > 0 ? '+' : ''}{z.differenz}</td><td class="n"><b>{z.punkte}</b></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{/each}
	</div>
</div>
