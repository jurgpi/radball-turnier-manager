<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let loeschen = $state<number | null>(null);
	const datum = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString('de-AT');
</script>

<div class="page">
	<div class="bar"><a href="/" class="btn sm">← Bewerbe</a></div>
	<h1>{data.bewerb.name}</h1>
	{#if data.bewerb.veranstalter}<p class="sub">{data.bewerb.veranstalter}</p>{/if}
	{#if form?.fehler}<p class="err">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="pill l">{form.ok}</p>{/if}

	<div class="grid">
		{#each data.bewerb.runden as r (r.id)}
			<div class="panel">
				<div class="bar">
					<h3>{r.nr}. Runde · {r.ort}</h3><span class="sp"></span>
					<button class="sm" type="button" aria-label="{r.nr}. Runde löschen" onclick={() => (loeschen = r.id)}>×</button>
				</div>
				<p class="sub">{datum(r.datum)} · Beginn {r.beginn} Uhr · {r.gruppen.length} Gruppen</p>
				<div class="bar">
					<a class="btn p" href="/runden/{r.id}">Planung</a>
					<a class="btn" href="/runden/{r.id}/spielplan">Spielplan</a>
					<a class="btn" href="/runden/{r.id}/tabellen">Tabellen</a>
				</div>
				{#if loeschen === r.id}
					<form method="POST" action="?/loeschen" use:enhance={() => async ({ update }) => { loeschen = null; await update(); }} class="bar">
						<input type="hidden" name="id" value={r.id} />
						<span class="sub">{r.nr}. Runde in {r.ort} mit allen Gruppen und Spielen löschen? Das lässt sich nicht rückgängig machen.</span>
						<button class="danger sm">Ja, löschen</button>
						<button class="sm" type="button" onclick={() => (loeschen = null)}>Abbrechen</button>
					</form>
				{/if}
			</div>
		{/each}
	</div>

	<form method="POST" action="?/runde" use:enhance class="panel">
		<h3>Neue Runde</h3>
		<div class="bar" style="align-items:end">
			<label class="f">Spielort<input name="ort" required placeholder="z. B. Sulz" /></label>
			<label class="f">Datum<input name="datum" type="date" required /></label>
			<label class="f">Beginn<input name="beginn" type="time" value="09:00" /></label>
			<button class="p">Runde anlegen</button>
		</div>
	</form>
</div>
