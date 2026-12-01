<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Zeile = PageProps['data']['felder'][number]['spiele'][number];
	// lokale Kopie, damit beim Ziehen sofort umsortiert werden kann
	// svelte-ignore state_referenced_locally (Startwert fürs Server-Rendern; danach gleicht der $effect ab)
	let reihen = $state<Zeile[][]>(data.felder.map((f) => f.spiele));
	let ziehen = $state<{ feld: number; id: number; vorher: string } | null>(null);
	let sendet = $state(false);
	$effect(() => {
		const neu = data.felder.map((f) => f.spiele);
		if (!ziehen) reihen = neu;
	});

	// Live: bei Änderungen (Anpfiff, Abpfiff, Uhr) Prognose neu laden
	const live = liveVerbindung(data.runde.id, () => {});
	let letzterStand = 0;
	$effect(() => {
		const t = live.zustand.stand?.serverZeit ?? 0;
		if (!letzterStand) return void (letzterStand = t);
		if (t !== letzterStand && !ziehen && !sendet) {
			letzterStand = t;
			void invalidateAll();
		}
	});
	onMount(() => live.start());
	onDestroy(() => live.stopp());

	const offen = (z: Zeile) => z.status === 'geplant';
	const reihenfolgeText = (f: number) => reihen[f - 1].filter(offen).map((z) => z.id).join(',');

	let formFeld = $state(1);
	let formIds = $state('');
	let formular: HTMLFormElement;
	async function speichern(feld: number) {
		formFeld = feld;
		formIds = reihenfolgeText(feld);
		await tick();
		formular.requestSubmit();
	}

	function pfeil(feld: number, id: number, richtung: -1 | 1) {
		const liste = reihen[feld - 1];
		const offeneIdx = liste.map((z, i) => (offen(z) ? i : -1)).filter((i) => i >= 0);
		const k = offeneIdx.findIndex((i) => liste[i].id === id);
		const ziel = k + richtung;
		if (k < 0 || ziel < 0 || ziel >= offeneIdx.length) return;
		const neu = [...liste];
		[neu[offeneIdx[k]], neu[offeneIdx[ziel]]] = [neu[offeneIdx[ziel]], neu[offeneIdx[k]]];
		reihen[feld - 1] = neu;
		void speichern(feld);
	}

	// Ziehen mit Maus oder Finger: Zeile am Griff festhalten und über die anderen offenen Spiele schieben
	function greifen(e: PointerEvent, feld: number, id: number) {
		if (!data.darfPlanen || sendet) return;
		e.preventDefault();
		try {
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		} catch {
			/* ohne Capture geht es auch: Bewegung und Loslassen hören am Fenster mit */
		}
		ziehen = { feld, id, vorher: reihenfolgeText(feld) };
	}
	function bewegen(e: PointerEvent) {
		if (!ziehen) return;
		const liste = reihen[ziehen.feld - 1];
		const zeilen = [...document.querySelectorAll<HTMLElement>(`[data-feld="${ziehen.feld}"] [data-offen]`)];
		const andere = zeilen.filter((el) => Number(el.dataset.id) !== ziehen!.id);
		const ziel = andere.filter((el) => {
			// Zeilen sind „display: contents“ (Spalten bündig) – daher die erste Zelle messen
			const r = (el.firstElementChild as HTMLElement).getBoundingClientRect();
			return r.top + r.height / 2 < e.clientY;
		}).length;
		const gezogen = liste.find((z) => z.id === ziehen!.id)!;
		const rest = liste.filter((z) => offen(z) && z.id !== gezogen.id);
		rest.splice(ziel, 0, gezogen);
		const neu = [...liste.filter((z) => !offen(z)), ...rest];
		if (neu.map((z) => z.id).join() !== liste.map((z) => z.id).join()) reihen[ziehen.feld - 1] = neu;
	}
	function loslassen() {
		if (!ziehen) return;
		const { feld, vorher } = ziehen;
		ziehen = null;
		if (reihenfolgeText(feld) !== vorher) void speichern(feld);
	}

	// feste Pausen an der passenden Stelle zwischen den Spielen einblenden
	function mitPausen(liste: Zeile[]) {
		const aus: ({ art: 'spiel'; z: Zeile } | { art: 'pause'; beginn: number; dauer: number; name: string })[] = [];
		const rest = [...data.pausen].sort((a, b) => a.beginn - b.beginn);
		for (const z of liste) {
			const wann = offen(z) ? z.prognose : z.plan; // gespielte nach Plan einordnen, offene nach Prognose
			while (rest.length && rest[0].beginn <= wann) aus.push({ art: 'pause', ...rest.shift()! });
			aus.push({ art: 'spiel', z });
		}
		return aus;
	}
	const mehrFelder = $derived(data.runde.felder > 1);
	const spaet = $derived(Math.max(0, ...reihen.flat().filter(offen).map((z) => z.prognose - z.plan)));
</script>

<svelte:window onpointermove={bewegen} onpointerup={loslassen} onpointercancel={loslassen} />

<div class="page">
	<div class="bar"><a href="/runden/{data.runde.id}" class="btn sm">← Planung</a></div>
	<div class="bar">
		<h1>Zeitplan · {data.runde.nr}. Runde {data.runde.ort}</h1>
		<span class="sp"></span>
		{#if spaet > 0}<span class="pill d">bis zu {spaet} min später als geplant</span>{:else}<span class="pill l">im Plan</span>{/if}
		{#if data.darfPlanen}
			<form method="POST" action="?/anpassen" use:enhance><button disabled={spaet === 0}>Plan an Verspätung anpassen</button></form>
		{/if}
	</div>
	{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="pill l" role="status">{form.ok}</p>{/if}
	{#if data.runde.manuell}
		<div class="manuell">
			<span><b>Reihenfolge von Hand angepasst.</b> Bei Änderungen an Beginn, Pausen oder Spielzeiten bleibt sie erhalten, nur die Zeiten werden neu gerechnet. Neue Spiele, eine andere Feldanzahl oder Gruppenreihenfolge planen automatisch neu.</span>
			{#if data.darfPlanen}
				<form method="POST" action="?/neuPlanen" use:enhance={({ cancel }) => { if (!confirm('Die von Hand angepasste Reihenfolge verwerfen und den Zeitplan automatisch neu planen?')) cancel(); }}>
					<button class="sm">Automatisch neu planen</button>
				</form>
			{/if}
		</div>
	{/if}
	<p class="sub">
		<b>Plan</b> = ausgehängte Zeit · <b>Neu</b> = voraussichtlich, aus Anpfiff, Abpfiff und laufender Uhr.
		{#if data.darfPlanen}Offene Spiele am Griff <span aria-hidden="true">⠿</span> ziehen oder mit ↑ ↓ verschieben – die Zeiten werden danach neu geplant.{/if}
	</p>

	<form
		method="POST"
		action="?/verschieben"
		bind:this={formular}
		hidden
		use:enhance={() => {
			sendet = true;
			return async ({ update }) => {
				await update({ reset: false });
				sendet = false;
			};
		}}
	>
		<input name="feld" value={formFeld} />
		<input name="ids" value={formIds} />
	</form>

	<div class="felder" class:eins={!mehrFelder}>
		{#each reihen as liste, fi (fi)}
			<section class="panel" data-feld={fi + 1} aria-label={mehrFelder ? `Feld ${fi + 1}` : 'Spiele'}>
				{#if mehrFelder}<h2>Feld {fi + 1}</h2>{/if}
				<div class="liste" class:sendet>
					<span class="kopfz"></span><span class="kopfz">Plan</span><span class="kopfz">Neu</span><span class="kopfz">Spiel</span><span class="kopfz"></span>
					{#each mitPausen(liste) as e, i (e.art === 'spiel' ? e.z.id : `p${i}`)}
						{#if e.art === 'pause'}
							<div class="pause">{uhrzeit(e.beginn)}–{uhrzeit(e.beginn + e.dauer)} · {e.name}</div>
						{:else}
							{@const z = e.z}
							{@const v = z.prognose - z.plan}
							<div
								class="zeile"
								class:zieht={ziehen?.id === z.id}
								class:fertig={z.status === 'beendet'}
								data-id={z.id}
								data-offen={offen(z) ? '' : undefined}
							>
								<span class="griff">
									{#if data.darfPlanen && offen(z)}
										<button type="button" class="ziehgriff" aria-label="{z.gruppe} Spiel {z.nr} verschieben" onpointerdown={(ev) => greifen(ev, fi + 1, z.id)}>⠿</button>
									{/if}
								</span>
								<span class="zt" class:alt={v !== 0 && offen(z)}>{uhrzeit(z.plan)}</span>
								<span class="zt">{#if offen(z) && v !== 0}<b class:spaet={v > 0}>{uhrzeit(z.prognose)}</b>{:else}–{/if}</span>
								<span class="spiel">
									<span class="pill g{z.farbe}">{z.gruppe}</span>
									<span class="paar">{z.heim} – {z.gast}</span>
								</span>
								<span class="rechts">
									{#if z.status === 'beendet'}<b>{z.ergebnis}</b>
									{:else if z.status === 'laeuft'}<span class="pill l">läuft</span>
									{:else if data.darfPlanen}
										<button type="button" class="sm" aria-label="{z.gruppe} Spiel {z.nr} früher" onclick={() => pfeil(fi + 1, z.id, -1)}>↑</button>
										<button type="button" class="sm" aria-label="{z.gruppe} Spiel {z.nr} später" onclick={() => pfeil(fi + 1, z.id, 1)}>↓</button>
									{/if}
								</span>
							</div>
						{/if}
					{:else}
						<p class="sub voll">Keine Spiele.</p>
					{/each}
				</div>
			</section>
		{/each}
	</div>
	{#if data.gestrichen.length}
		<p class="note">Nicht im Zeitplan (gestrichen oder nicht angetreten): {data.gestrichen.map((s) => `${s.gruppe} Spiel ${s.nr}`).join(', ')}</p>
	{/if}
</div>

<style>
	.manuell { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; background: var(--en-h); border-radius: 8px; padding: 10px 12px; font-size: 14px; }
	.manuell span { flex: 1; min-width: 260px; }
	.felder { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
	.felder.eins { grid-template-columns: minmax(0, 760px); }
	.liste { display: grid; grid-template-columns: 34px auto auto minmax(0, 1fr) auto; column-gap: 10px; align-items: center; }
	.liste.sendet { opacity: 0.6; }
	.zeile, .pause { display: contents; }
	.zeile > span { padding-block: 6px; border-bottom: 1px solid var(--line); min-height: 44px; display: flex; align-items: center; gap: 6px; }
	.zeile.zieht > span { background: var(--en-h); }
	.zeile.fertig > span { color: var(--grau); }
	.pause { grid-column: 1 / -1; }
	.liste > .pause { display: block; grid-column: 1 / -1; padding: 6px 10px; margin-block: 4px; background: var(--warn-bg); color: var(--warn); border-radius: 6px; font-size: 13px; font-weight: 600; }
	.kopfz { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--grau); padding-bottom: 4px; }
	.zt { font-family: var(--mono); font-variant-numeric: tabular-nums; }
	.zt.alt { color: var(--grau); text-decoration: line-through; }
	.spaet { color: var(--warn); }
	.spiel { min-width: 0; flex-wrap: wrap; }
	.paar { overflow-wrap: anywhere; }
	.rechts { justify-content: flex-end; }
	.ziehgriff { touch-action: none; cursor: grab; font-size: 18px; padding: 6px 8px; line-height: 1; border-color: transparent; background: transparent; }
	.zeile.zieht .ziehgriff { cursor: grabbing; }
	.voll { grid-column: 1 / -1; }
	.sp { flex: 1; }
	/* Gruppenfarben */
	.pill.g0 { background: #e3ecfa; color: #1f4d9a; }
	.pill.g1 { background: #e3f3e9; color: #2e7d4f; }
	.pill.g2 { background: #fcf1d8; color: #8a5a00; }
	.pill.g3 { background: #f6e6f1; color: #8e2c6c; }
	.pill.g4 { background: #e2f4f6; color: #12636e; }
	.pill.g5 { background: #efe9f9; color: #5b3a9a; }
	@media (prefers-color-scheme: dark) {
		.pill.g0 { background: #18294a; color: #9dbef7; }
		.pill.g1 { background: #12321f; color: #7bd3a0; }
		.pill.g2 { background: #3a2c0c; color: #f2c46a; }
		.pill.g3 { background: #3a1830; color: #f0a5d3; }
		.pill.g4 { background: #0f3136; color: #7fd6e0; }
		.pill.g5 { background: #2a2045; color: #c3aef2; }
	}
</style>
