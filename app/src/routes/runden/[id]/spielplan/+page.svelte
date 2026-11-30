<script lang="ts">
	import { enhance } from '$app/forms';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.runde);
	const mehrFelder = $derived(r.felder > 1);
</script>

<div class="page">
	<div class="bar"><a href="/runden/{r.id}" class="btn sm">← Planung</a></div>
	<div class="bar">
		<h1>Spielplan · {r.nr}. Runde {r.ort}</h1><span class="sp"></span>
		<a class="btn" href="/runden/{r.id}/tabellen">Tabellen</a>
		<a class="btn" href="/runden/{r.id}/zeitplan">Zeitplan</a>
		<a class="btn" href="/runden/{r.id}/gericht">Wettkampfgericht</a>
		<a class="btn" href="/runden/{r.id}/tafel" target="_blank" rel="noopener">Anzeigetafel ↗</a>
	</div>
	{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="pill l" role="status">{form.ok}</p>{/if}

	<div class="panel scroll">
		<table>
			<thead>
				<tr><th>Zeit</th>{#if mehrFelder}<th>Feld</th>{/if}<th>Gruppe</th><th>Nr.</th><th>Begegnung</th><th class="n">Ergebnis</th><th></th></tr>
			</thead>
			<tbody>
				{#each data.spiele as s (s.id)}
					<tr>
						<td class="zeit">{uhrzeit(s.start)}</td>
						{#if mehrFelder}<td>{s.feld}</td>{/if}
						<td>{s.gruppe}</td>
						<td>{s.nr}</td>
						<td>{s.heim.name} – {s.gast.name}</td>
						<td class="n">
							{#if s.status === 'beendet'}
								<b>{s.toreHeim} : {s.toreGast}</b>
							{:else}
								<form method="POST" action="?/ergebnis" use:enhance class="erg">
									<input type="hidden" name="id" value={s.id} />
									<input name="toreHeim" type="number" min="0" max="50" required aria-label="Tore {s.heim.name}" />
									<span>:</span>
									<input name="toreGast" type="number" min="0" max="50" required aria-label="Tore {s.gast.name}" />
									<button class="sm">Speichern</button>
								</form>
							{/if}
						</td>
						<td>
							{#if s.status === 'beendet'}
								<form method="POST" action="?/zuruecksetzen" use:enhance><input type="hidden" name="id" value={s.id} /><button class="sm">Öffnen</button></form>
							{/if}
						</td>
					</tr>
				{:else}
					<tr><td colspan="7">Noch keine Spiele. In der Planung Mannschaften eintragen und „Spielplan neu erzeugen“ wählen.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="note">Hier werden Ergebnisse nachträglich eingetragen oder korrigiert. Live mit Uhr, Toren und Strafen läuft über das Wettkampfgericht.</p>
</div>

<style>
	.zeit {
		font-family: var(--mono);
		font-weight: 700;
	}
	.erg {
		display: inline-flex;
		gap: 4px;
		align-items: center;
	}
	.erg input {
		width: 52px;
	}
</style>
