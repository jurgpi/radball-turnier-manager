<script lang="ts">
	import { ROLLEN, istRolle } from '#lib/rollen.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const zeit = (d: Date) => new Date(d).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Vienna' });
	const rolle = (r: string) => (istRolle(r) ? ROLLEN[r] : r === 'system' ? 'automatisch' : r);
</script>

<div class="page">
	<div class="bar">
		<h1>Protokoll</h1>
		<span class="sp"></span>
		<form method="GET" class="bar">
			<input name="q" value={data.q} placeholder="Suchen: Name, Spiel, Aktion …" aria-label="Protokoll durchsuchen" />
			<button>Suchen</button>
			{#if data.q}<a class="btn" href="/protokoll">Alle</a>{/if}
		</form>
	</div>
	<p class="sub">Wer hat wann was geändert oder eingegeben – die letzten 300 Einträge{data.q ? ` mit „${data.q}“` : ''}.</p>
	<div class="panel">
		<table>
			<thead><tr><th>Zeit</th><th>Wer</th><th>Was</th></tr></thead>
			<tbody>
				{#each data.liste as e (e.id)}
					<tr>
						<td class="z">{zeit(e.zeit)}</td>
						<td>{e.benutzer}{#if e.rolle}<small>{rolle(e.rolle)}</small>{/if}</td>
						<td>{e.text}</td>
					</tr>
				{:else}
					<tr><td colspan="3">Keine Einträge.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	.panel { overflow-x: auto; }
	.z { white-space: nowrap; font-family: var(--mono); font-size: 13px; }
	small { display: block; color: var(--grau); font-size: 12px; }
	.sp { flex: 1; }
</style>
