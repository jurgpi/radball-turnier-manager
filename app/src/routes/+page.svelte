<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const datum = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString('de-AT');
</script>

<div class="page">
	<h1>Bewerbe</h1>

	{#each data.bewerbe as b (b.id)}
		<a class="panel karte" href="/bewerbe/{b.id}">
			<div class="bar"><h2>{b.name}</h2><span class="sp"></span><span class="pill n">{b.runden.length} {b.runden.length === 1 ? 'Runde' : 'Runden'}</span></div>
			{#if b.veranstalter}<p class="sub">{b.veranstalter}</p>{/if}
			<div class="bar">
				{#each b.runden as r (r.id)}<span class="pill n">{r.nr}. Runde · {r.ort} · {datum(r.datum)}</span>{/each}
			</div>
		</a>
	{:else}
		<p class="sub">Noch kein Bewerb angelegt.</p>
	{/each}

	<form method="POST" action="?/neu" use:enhance class="panel">
		<h3>Neuer Bewerb</h3>
		{#if form?.fehler}<p class="err">{form.fehler}</p>{/if}
		<div class="bar" style="align-items:end">
			<label class="f">Name<input name="name" required placeholder="z. B. Landesmeisterschaft 2027" /></label>
			<label class="f">Veranstalter<input name="veranstalter" placeholder="z. B. Landesverband" /></label>
			<button class="p">Anlegen</button>
		</div>
	</form>
</div>

<style>
	.karte {
		text-decoration: none;
		color: inherit;
		border: 1px solid transparent;
	}
	.karte:hover {
		border-color: var(--en);
	}
</style>
