<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/Icon.svelte';
	import RundenDatum from '#lib/RundenDatum.svelte';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const wann = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
	const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date());
</script>

<div class="page">
	<h1>Bewerbe</h1>

	{#each data.bewerbe as b (b.id)}
		<section class="panel bewerb">
			<div class="bar">
				<div>
					<h2>{b.name}</h2>
					{#if b.veranstalter}<p class="sub">{b.veranstalter}</p>{/if}
				</div>
				<span class="sp"></span>
				<a class="btn" href="/bewerbe/{b.id}">Bewerb verwalten</a>
			</div>
			<ul class="runden">
				{#each b.runden as r (r.id)}
					<li>
						<a href="/runden/{r.id}">
							<RundenDatum iso={r.datum} />
							<span class="text"><b>{rundenTitel({ ...r, art: b.art })}</b><span class="sub">{wann(r.datum)}</span></span>
							{#if r.datum === heute}<span class="pill l">heute</span>{/if}
							<Icon name="weiter" />
						</a>
					</li>
				{:else}<li class="sub">Noch keine Runde. Unter „Bewerb verwalten“ die erste anlegen.</li>{/each}
			</ul>
		</section>
	{:else}
		<p class="sub">Noch kein Bewerb angelegt.</p>
	{/each}

	<form method="POST" action="?/neu" use:enhance class="panel">
		<h3>Neuer Bewerb</h3>
		{#if form?.fehler}<p class="err">{form.fehler}</p>{/if}
		<div class="bar" style="align-items:end">
			<label class="f">Name<input name="name" required placeholder="z. B. Landesmeisterschaft 2027" /></label>
			<label class="f">Turnierart
				<select name="art"><option value="radball">Radball (Cup, Meisterschaft)</option><option value="gruempel">Grümpelturnier (Kategorien mit Finalrunde)</option></select>
			</label>
			<label class="f">Veranstalter<input name="veranstalter" placeholder="z. B. Landesverband" /></label>
			<button class="p">Anlegen</button>
		</div>
	</form>
</div>

<style>
	.bewerb { gap: 14px; }
	.runden { list-style: none; margin: 0 -18px -18px; padding: 0; border-top: 1px solid var(--line); }
	.runden li { border-bottom: 1px solid var(--line); }
	.runden li:last-child { border-bottom: 0; }
	.runden li.sub { padding: 14px 18px; }
	.runden a { display: flex; align-items: center; gap: 14px; padding: 12px 18px; color: inherit; text-decoration: none; transition: background-color 0.15s; }
	.runden li:last-child a { border-radius: 0 0 11px 11px; }
	.runden a:hover { background: var(--fl); }
	.runden a > :global(svg) { color: var(--grau); }
	.runden a:hover > :global(svg) { color: var(--en); }
	.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
</style>
