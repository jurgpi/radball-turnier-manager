<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { abschnitt, anzeige, mmss, phasenName, type Phase } from '#lib/domain/uhr.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import type { LiveStand } from '#lib/server/live.ts';
	import { darf } from '#lib/rollen.ts';
	import Icon from '#lib/Icon.svelte';
	import RundenKopf from '#lib/RundenKopf.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	const rundeId = data.rundeId;
	const live = liveVerbindung(rundeId, () => {});
	const z = live.zustand;
	onMount(() => live.start());
	onDestroy(() => live.stopp());

	type Sp = LiveStand['spiele'][number];
	const stand = $derived(z.stand);
	const darfPlanen = $derived(darf(data.benutzer?.rolle, 'planung'));
	const mehrFelder = $derived((stand?.runde.felder ?? 1) > 1);
	const zaehlt = (s: Sp) => !s.gestrichen && !s.nichtAngetreten;
	const fertig = $derived(stand?.spiele.filter((s) => s.status === 'beendet' || s.gestrichen).length ?? 0);
	const gesamt = $derived(stand?.spiele.length ?? 0);
	const verzug = (s: Sp) => (s.status === 'geplant' && zaehlt(s) ? s.prognose - s.start : 0);
	const maxVerzug = $derived(Math.max(0, ...(stand?.spiele ?? []).map(verzug)));
	const endeVerzug = $derived(stand?.ende.prognose != null && stand.ende.plan != null ? stand.ende.prognose - stand.ende.plan : 0);
	const uhrVon = (s: Sp) => anzeige({ phase: s.phase as Phase, gelaufenMs: s.gelaufenMs, laeuftSeit: s.laeuftSeit, pauseSeit: s.pauseSeit, halbzeitMin: s.halbzeitMin, pauseMin: s.pauseMin, ggMin: s.ggMin }, z.jetzt);
	const band = (feld: number) => z.signale.find((s) => s.feld === feld && s.art !== 'anpfiff' && s.bis > Date.now()) ?? null;
	const name = (s: Sp, seite: string) => (seite === 'heim' ? s.heimKurz : s.gastKurz);
	const ereignisse = $derived(
		stand
			? [...stand.ereignisse]
					.reverse()
					.slice(0, 8)
					.map((e) => ({ e, s: stand.spiele.find((x) => x.id === e.spielId) }))
					.filter((x): x is { e: (typeof stand.ereignisse)[number]; s: Sp } => !!x.s)
			: []
	);
</script>

<div class="page">
	{#if !stand}
		<p class="sub">Verbinde …</p>
	{:else}
		<RundenKopf runde={stand.runde} seite="leitung">
			{#snippet rechts()}<span class="pill {z.verbunden ? 'l' : 'x'}">{z.verbunden ? 'live verbunden' : 'keine Verbindung'}</span>{/snippet}
		</RundenKopf>
		<p class="lage">
			<span><b>{fertig} von {gesamt}</b> Spielen beendet</span>
			{#if stand.ende.prognose !== null}
				<span class:spaet={endeVerzug >= 1}>Turnierende <b>{uhrzeit(stand.ende.prognose)}</b>{stand.ende.plan !== null ? ` (Plan ${uhrzeit(stand.ende.plan)})` : ''}</span>
			{/if}
		</p>
		{#if page.form?.ok}<p class="meldung" role="status">{page.form.ok}</p>{/if}
		{#if stand.halle && !stand.halle.online}
			<p class="hinweis"><b>Hallen-Laptop ohne Server</b> – der Spielbetrieb läuft am Laptop weiter{stand.halle.offen ? `, ${stand.halle.offen} Spiele warten aufs Übertragen` : ''}.</p>
		{/if}
		{#if maxVerzug >= 1}
			<div class="hinweis verzug">
				<span><b>Verzug: bis zu {maxVerzug} min.</b> Folgespiele, Anzeigetafel, Infoscreen und Fan-App zeigen schon die neuen Zeiten. Für neue Aushänge den Plan anpassen.</span>
				{#if darfPlanen}
					<form method="POST" action="/runden/{rundeId}/zeitplan?/anpassen" use:enhance={({ cancel }) => { if (!confirm(`Alle offenen Spiele auf die neuen Zeiten setzen (bis zu ${maxVerzug} min später)?`)) cancel(); }}>
						<button class="sm p">Plan an Verspätung anpassen</button>
					</form>
				{/if}
				<a class="btn sm" href="/runden/{rundeId}/zeitplan">Zeitplan</a>
			</div>
		{/if}

		<div class="felder">
			{#each stand.felder as f (f.feld)}
				{@const s = f.spiel as Sp | null}
				{@const b = band(f.feld)}
				<section class="panel feld">
					{#if b}<div class="band fc{f.feld}" role="status">{b.text}</div>{/if}
					<div class="kopf">
						<h2>{mehrFelder ? `Feld ${f.feld}` : 'Aktuelles Spiel'}</h2>
						<span class="sp"></span>
						{#if s && verzug(s) >= 1}<span class="pill d">+{verzug(s)} min</span>{/if}
						{#if s}<span class="pill {s.phase === 'geplant' ? 'n' : s.phase === 'hp' ? 'd' : 'l'}">{phasenName(s)}</span>{/if}
					</div>
					{#if s}
						{@const u = uhrVon(s)}
						<p class="sub">{s.gruppe} · {s.titel} · Plan {uhrzeit(s.start)}{#if s.phase === 'geplant' && verzug(s) >= 1} · neu {uhrzeit(s.prognose)}{/if}</p>
						<div class="brett">
							<span class="team">{s.heim}</span>
							<span class="tore">{s.toreHeim} : {s.toreGast}</span>
							<span class="team">{s.gast}</span>
							<span class="uhr" class:laeuft={u.laeuft}>{u.text}</span>
						</div>
						<div class="bar">
							<a class="btn p" href="/runden/{rundeId}/gericht?feld={f.feld}">Wettkampfgericht</a>
							<a class="btn" href="/runden/{rundeId}/tafel?feld={f.feld}" target="_blank" rel="noopener">Anzeigetafel <Icon name="extern" groesse={14} /></a>
						</div>
					{:else}
						<p class="sub">Alle Spiele{mehrFelder ? ' auf diesem Feld' : ''} sind beendet.</p>
					{/if}
					<h3>Als Nächstes</h3>
					{#each f.naechste.slice(0, 3) as n (n.id)}
						{@const v = verzug(n as Sp)}
						<div class="naechst">
							<span class="zt" class:alt={v >= 1}>{uhrzeit(n.start)}</span>
							<span class="zt">{#if v >= 1}<b class="spaet">{uhrzeit(n.prognose)}</b>{/if}</span>
							<span>{n.heimKurz} – {n.gastKurz}</span>
							<span class="pill n">{n.gruppe}</span>
						</div>
					{:else}<p class="sub">–</p>{/each}
				</section>
			{/each}
		</div>

		<div class="unten">
			<section class="panel">
				<h2>Gruppen</h2>
				{#each stand.gruppen as g (g.id)}
					{@const sp = stand.spiele.filter((s) => s.gruppeId === g.id)}
					{@const ok = sp.filter((s) => s.status === 'beendet' || s.gestrichen).length}
					<div class="gruppe">
						<span>{g.name}</span>
						<span class="balken" aria-hidden="true"><i style="width: {sp.length ? (ok / sp.length) * 100 : 0}%"></i></span>
						<span class="zahl">{ok} / {sp.length}</span>
					</div>
				{/each}
				<a class="btn sm" href="/runden/{rundeId}/tabellen">Tabellen</a>
			</section>
			<section class="panel">
				<h2>Letzte Ereignisse</h2>
				{#each ereignisse as { e, s } (e.id)}
					<div class="row"><span>{e.halbzeit === 4 ? '' : `${mmss(e.spielzeitMs)} · `}{abschnitt(e.halbzeit, s.halbzeiten)} · {s.gruppe}</span><span>{e.art === 'tor' ? 'Tor' : e.detail} {name(s, e.seite)}</span></div>
				{:else}<p class="sub">Noch keine Tore oder Strafen in den laufenden Spielen.</p>{/each}
			</section>
		</div>
	{/if}
</div>

<style>
	.hinweis { background: var(--warn-bg); color: var(--warn); border-radius: 8px; padding: 10px 12px; margin: 0; font-size: 14px; }
	.verzug { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
	.verzug span { flex: 1; min-width: 260px; }
	.felder { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); }
	.feld { position: relative; overflow: hidden; }
	.kopf { display: flex; align-items: center; gap: 8px; }
	.lage { display: flex; flex-wrap: wrap; gap: 4px 28px; margin: 0; color: var(--grau); }
	.lage b { color: var(--fg); font-variant-numeric: tabular-nums; }
	.lage .spaet b { color: var(--warn); }
	/* Spielstand wie auf der Anzeigetafel */
	.brett { background: #0c1e44; color: #fff; border-radius: 10px; padding: 18px 16px 14px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 4px 16px; align-items: center; text-align: center; }
	.team { font-family: var(--display); font-weight: 600; font-size: 24px; line-height: 1.1; overflow-wrap: anywhere; }
	.tore { font-family: var(--display); font-weight: 800; font-size: 52px; line-height: 1; }
	.uhr { grid-column: 1 / -1; font-family: var(--mono); font-size: 24px; font-weight: 700; color: #9dbef7; }
	.uhr.laeuft { color: #f2b33d; }
	.naechst:last-child { border-bottom: 0; }
	.naechst { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; gap: 8px; align-items: center; font-size: 14px; padding: 4px 0; border-bottom: 1px solid var(--line); }
	.zt { font-family: var(--mono); }
	.zt.alt { color: var(--grau); text-decoration: line-through; }
	.spaet { color: var(--warn); }
	.unten { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
	.gruppe { display: grid; grid-template-columns: minmax(0, 1fr) 90px auto; gap: 8px; align-items: center; font-size: 14px; }
	.balken { height: 8px; background: var(--line); border-radius: 4px; overflow: hidden; }
	.balken i { display: block; height: 100%; background: var(--ok); }
	.zahl { font-family: var(--mono); font-size: 13px; color: var(--grau); }
	.band { position: absolute; inset: 0 0 auto 0; padding: 6px; text-align: center; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #0c1e44; }
	.fc1 { background: #f2b33d; } .fc2 { background: #4fc3f7; } .fc3 { background: #f48fb1; }
</style>
