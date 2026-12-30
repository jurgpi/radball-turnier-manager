<script lang="ts">
	// Gemeinsamer Kopf aller Verwaltungsseiten einer Runde: Titel, Datum und immer dieselben Reiter.
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import { rundenTitel } from './runde.ts';

	type Seite = 'planung' | 'leitung' | 'spielplan' | 'zeitplan' | 'tabellen' | 'druck';
	type Props = {
		runde: { id: number; nr: number; ort: string; art?: string; datum?: string };
		seite: Seite;
		angemeldet?: boolean;
		zurueck?: { href: string; text: string };
		rechts?: Snippet;
	};
	let { runde, seite, angemeldet = true, zurueck, rechts }: Props = $props();

	const REITER: [Seite, string, string][] = [
		['planung', '', 'Planung'],
		['leitung', '/leitung', 'Turnierleitung'],
		['spielplan', '/spielplan', 'Spielplan'],
		['zeitplan', '/zeitplan', 'Zeitplan'],
		['tabellen', '/tabellen', 'Tabellen'],
		['druck', '/druck', 'Druck']
	];
	const EXTERN = [['tafel', 'Anzeigetafel'], ['info', 'Infoscreen'], ['fan', 'Fan-App']];
	const datum = $derived(
		runde.datum ? new Date(`${runde.datum}T12:00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : ''
	);
	const titel = $derived(REITER.find(([k]) => k === seite)?.[2]);

	// am Handy ist die Leiste schmal: aktiven Reiter in den sichtbaren Bereich holen
	let leiste = $state<HTMLElement>();
	$effect(() => {
		const an = leiste?.querySelector<HTMLElement>('[aria-current]');
		if (leiste && an) leiste.scrollLeft = an.offsetLeft - 24;
	});
</script>

<svelte:head><title>{titel} · {rundenTitel(runde, ' ')}</title></svelte:head>

<div class="rundenkopf">
	{#if zurueck}<a class="zurueck" href={zurueck.href}><Icon name="zurueck" groesse={15} />{zurueck.text}</a>{/if}
	<div class="titel">
		<h1>{rundenTitel(runde)}</h1>
		{#if datum}<span class="sub">{datum}</span>{/if}
		{#if rechts}<span class="rechts">{@render rechts()}</span>{/if}
	</div>
	{#if angemeldet}
		<nav class="reiter" aria-label="Bereiche der Runde" bind:this={leiste}>
			{#each REITER as [k, pfad, text] (k)}
				<a href="/runden/{runde.id}{pfad}" aria-current={k === seite ? 'page' : undefined}>{text}</a>
			{/each}
			<a href="/runden/{runde.id}/gericht">Wettkampfgericht</a>
			<span class="luecke"></span>
			{#each EXTERN as [pfad, text] (pfad)}
				<a class="extern" href="/runden/{runde.id}/{pfad}" target="_blank" rel="noopener">{text}<Icon name="extern" groesse={14} /></a>
			{/each}
		</nav>
	{/if}
</div>

<style>
	.rundenkopf { display: flex; flex-direction: column; gap: 6px; }
	.zurueck { display: inline-flex; align-items: center; gap: 5px; align-self: flex-start; font-size: 13.5px; font-weight: 600; text-decoration: none; min-height: 28px; }
	.zurueck:hover { text-decoration: underline; text-underline-offset: 3px; }
	.titel { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
	.titel h1 { font-size: 36px; }
	.rechts { margin-left: auto; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; align-self: center; }
	.reiter { position: relative; display: flex; gap: 2px; margin-top: 6px; border-bottom: 1px solid var(--line-2); overflow-x: auto; scrollbar-width: none; }
	.reiter::-webkit-scrollbar { display: none; }
	.reiter a { display: inline-flex; align-items: center; gap: 3px; padding: 10px 10px 9px; font-size: 14px; font-weight: 600; color: var(--grau); text-decoration: none; white-space: nowrap; border-bottom: 3px solid transparent; transition: color 0.15s, background-color 0.15s; }
	.reiter a:hover { color: var(--fg); background: var(--en-h); }
	.reiter a:focus-visible { outline-offset: -3px; }
	.reiter a[aria-current] { color: var(--en); border-bottom-color: var(--en); }
	.reiter .extern { font-weight: 500; font-size: 13.5px; padding-inline: 8px; }
	.luecke { flex: 1; min-width: 12px; }
	@media (max-width: 600px) {
		.titel h1 { font-size: 30px; }
		.rechts { margin-left: 0; }
		.reiter { margin-inline: -16px; padding-inline: 8px; }
		.reiter a { padding-block: 13px 11px; }
	}
</style>
