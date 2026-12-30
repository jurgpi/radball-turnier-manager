<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/Icon.svelte';
	import RundenDatum from '#lib/RundenDatum.svelte';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const gruempel = $derived(data.bewerb.art === 'gruempel');
	const titel = (r: { nr: number; ort: string }) => rundenTitel({ ...r, art: data.bewerb.art });
	let loeschen = $state<number | null>(null);
	const wann = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
</script>

<div class="page">
	<div class="titel">
		<a class="zurueck" href="/"><Icon name="zurueck" groesse={15} />Bewerbe</a>
		<h1>{data.bewerb.name}</h1>
		{#if data.bewerb.veranstalter}<p class="sub">{data.bewerb.veranstalter}</p>{/if}
	</div>
	{#if form?.fehler}<p class="err">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="meldung" role="status">{form.ok}</p>{/if}

	<div class="grid">
		{#each data.bewerb.runden as r (r.id)}
			<div class="panel">
				<div class="kopfzeile">
					<RundenDatum iso={r.datum} />
					<div class="text">
						<h3>{titel(r)}</h3>
						<p class="sub">{wann(r.datum)}, {r.beginn} Uhr<br />{r.gruppen.filter((g) => g.art !== 'ko').length} {r.gruppen.filter((g) => g.art !== 'ko').length === 1 ? 'Gruppe' : 'Gruppen'}</p>
					</div>
					<button class="icon" type="button" aria-label="{titel(r)} löschen" onclick={() => (loeschen = r.id)}><Icon name="zu" groesse={16} /></button>
				</div>
				<div class="bar">
					<a class="btn p" href="/runden/{r.id}">Planung</a>
					<a class="btn" href="/runden/{r.id}/spielplan">Spielplan</a>
					<a class="btn" href="/runden/{r.id}/tabellen">Tabellen</a>
				</div>
				{#if loeschen === r.id}
					<form method="POST" action="?/loeschen" use:enhance={() => async ({ update }) => { loeschen = null; await update(); }} class="bar">
						<input type="hidden" name="id" value={r.id} />
						<span class="sub">{titel(r)} mit allen Gruppen und Spielen löschen? Das lässt sich nicht rückgängig machen.</span>
						<button class="danger sm">Ja, löschen</button>
						<button class="sm" type="button" onclick={() => (loeschen = null)}>Abbrechen</button>
					</form>
				{/if}
			</div>
		{/each}
	</div>

	<form method="POST" action="?/runde" use:enhance class="panel">
		<h3>{gruempel ? 'Neuer Turniertag' : 'Neue Runde'}</h3>
		<div class="bar" style="align-items:end">
			<label class="f">Spielort<input name="ort" required placeholder="z. B. Sulz" /></label>
			<label class="f">Datum<input name="datum" type="date" required /></label>
			<label class="f">Beginn<input name="beginn" type="time" value={gruempel ? '17:00' : '09:00'} /></label>
			<button class="p">{gruempel ? 'Turniertag anlegen' : 'Runde anlegen'}</button>
		</div>
	</form>
</div>

<style>
	.titel { display: flex; flex-direction: column; gap: 4px; }
	.zurueck { display: inline-flex; align-items: center; gap: 5px; align-self: flex-start; font-size: 13.5px; font-weight: 600; text-decoration: none; min-height: 28px; }
	.zurueck:hover { text-decoration: underline; text-underline-offset: 3px; }
	.kopfzeile { display: flex; gap: 14px; align-items: flex-start; }
	.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
</style>
