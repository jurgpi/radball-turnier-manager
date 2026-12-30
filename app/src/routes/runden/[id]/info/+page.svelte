<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { anzeige, phasenName, type Phase } from '#lib/domain/uhr.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	const live = liveVerbindung(data.rundeId, () => {});
	const z = live.zustand;

	let sek = $state(10);
	let pausiert = $state(false);
	let basis = $state(0); // Index beim letzten Start/Weiterschalten
	let seit = $state(Date.now());
	let praesentation = $state(false);

	onMount(() => {
		try {
			sek = Number(localStorage.getItem('radball-info-sek')) || 10;
		} catch {
			/* kein Speicher */
		}
		live.start();
		document.body.classList.add('vollbild');
		const fs = () => (praesentation = !!document.fullscreenElement);
		document.addEventListener('fullscreenchange', fs);
		return () => document.removeEventListener('fullscreenchange', fs);
	});
	onDestroy(() => {
		live.stopp();
		document.body.classList.remove('vollbild');
	});

	const stand = $derived(z.stand);
	type St = NonNullable<typeof stand>;
	type Sp = St['spiele'][number];
	const seiten = $derived(stand ? ['live', ...stand.gruppen.map((g) => g.id), 'plan'] : []);
	const index = $derived(seiten.length ? (pausiert ? basis : basis + Math.floor((z.jetzt - z.versatz - seit) / (sek * 1000))) % seiten.length : 0);
	const fortschritt = $derived(pausiert ? 0 : (((z.jetzt - z.versatz - seit) % (sek * 1000)) / (sek * 1000)) * 100);
	const seite = $derived(seiten[index]);
	const gehe = (i: number) => {
		basis = ((i % seiten.length) + seiten.length) % seiten.length;
		seit = Date.now();
	};
	const sekSetzen = (e: Event) => {
		sek = Number((e.currentTarget as HTMLSelectElement).value);
		gehe(index);
		try {
			localStorage.setItem('radball-info-sek', String(sek));
		} catch {
			/* egal */
		}
	};
	async function praesentieren() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			praesentation = !praesentation;
		}
	}

	const mehrFelder = $derived((stand?.runde.felder ?? 1) > 1);
	const verspaetet = (s: Sp) => (s.status === 'geplant' ? s.prognose - s.start : 0);
	const uhrVon = (s: Sp) => anzeige({ phase: s.phase as Phase, gelaufenMs: s.gelaufenMs, laeuftSeit: s.laeuftSeit, pauseSeit: s.pauseSeit, halbzeitMin: s.halbzeitMin, pauseMin: s.pauseMin, ggMin: s.ggMin }, z.jetzt);
	const gruppe = $derived(stand && typeof seite === 'number' ? stand.gruppen.find((g) => g.id === seite) : null);
	const zaehlt = (s: Sp) => !s.gestrichen && !s.nichtAngetreten;
	const ergebnis = (s: Sp) => `${s.ergebnis}${s.nichtAngetreten ? ' w.o.' : ''}`;

	// Spielplan-Seite: die nächsten 12 offenen Spiele mit Pausen dazwischen
	const plan = $derived.by(() => {
		if (!stand) return [];
		const nx = stand.spiele.filter((s) => s.status === 'geplant' && zaehlt(s)).sort((a, b) => a.prognose - b.prognose || a.feld - b.feld).slice(0, 12);
		const pausen = stand.pausen.map((p) => ({ ...p, min: Number(p.beginn.slice(0, 2)) * 60 + Number(p.beginn.slice(3, 5)) }));
		const zeilen: ({ art: 'pause'; p: (typeof pausen)[number] } | { art: 'spiel'; s: Sp })[] = [];
		let zuletzt = -1;
		for (const s of nx) {
			for (const p of pausen) if (p.min > zuletzt && p.min <= s.prognose) zeilen.push({ art: 'pause', p });
			zuletzt = s.prognose;
			zeilen.push({ art: 'spiel', s });
		}
		return zeilen;
	});
	const band = $derived(z.signale.find((s) => s.art !== 'anpfiff' && s.bis > Date.now()) ?? null);
	const nameDerSeite = (x: string | number) => (x === 'live' ? 'Live' : x === 'plan' ? 'Spielplan' : (stand?.gruppen.find((g) => g.id === x)?.name ?? ''));
</script>

<svelte:head><title>Infoscreen · Radball Turniermanager</title></svelte:head>

{#snippet spaet(s: Sp)}{#if verspaetet(s) >= 1}<span class="dly">+{verspaetet(s)}</span>{/if}{/snippet}

<div class="info" class:praesentation>
	{#if !praesentation}
		<div class="steuer">
			<button onclick={() => gehe(index - 1)} aria-label="Vorherige Seite">‹</button>
			<button onclick={() => { if (pausiert) seit = Date.now(); else basis = index; pausiert = !pausiert; }}>{pausiert ? 'Weiter durchschalten' : 'Anhalten'}</button>
			<button onclick={() => gehe(index + 1)} aria-label="Nächste Seite">›</button>
			<label>Anzeigedauer
				<select value={sek} onchange={sekSetzen}>{#each [6, 10, 15, 20, 30] as s (s)}<option value={s}>{s} Sekunden</option>{/each}</select>
			</label>
			<button class="p" onclick={praesentieren}>Präsentationsmodus</button>
			<span class:weg={!z.verbunden} class="punkt" title={z.verbunden ? 'verbunden' : 'keine Verbindung'}></span>
		</div>
	{/if}

	{#if band}<div class="blitz fc{band.feld}" role="status">{mehrFelder ? `Feld ${band.feld} · ` : ''}{band.text}</div>{/if}

	{#if !stand}
		<div class="mitte">Verbinde …</div>
	{:else}
		<div class="kopf">
			<div>
				<div class="kick">
					{#if seite === 'live'}{mehrFelder ? 'Jetzt auf den Feldern' : 'Jetzt in der Halle'}{:else if seite === 'plan'}Weiterer Spielplan{:else if gruppe}{gruppe.ko ? 'Finalrunde' : 'Gruppe'} · Spielzeit {gruppe.halbzeiten === 1 ? '' : '2 × '}{gruppe.halbzeit} min{/if}
				</div>
				<h2>{#if seite === 'live'}{rundenTitel(stand.runde)}{:else if seite === 'plan'}Die nächsten Spiele{:else}{gruppe?.name}{/if}</h2>
			</div>
			<div class="uhrzeit"><b>{new Date(z.jetzt).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' })}</b><span class="kick">{stand.runde.bewerb}</span></div>
		</div>

		<div class="inhalt">
			{#if seite === 'live'}
				<div class="felder">
					{#each stand.felder as f (f.feld)}
						<div class="fbox">
							{#if !f.spiel}
								<div class="kick">{mehrFelder ? `Feld ${f.feld}` : 'Spielfeld'}</div>
								<div class="gross">Alle Spiele beendet</div>
							{:else}
								{@const s = f.spiel as Sp}
								{@const u = uhrVon(s)}
								<div class="kick">{mehrFelder ? `Feld ${f.feld} · ` : ''}{s.gruppe} · {s.titel}</div>
								<div class="vs"><div>{s.heim}</div><div class="sc">{s.phase === 'geplant' ? '– : –' : `${s.toreHeim} : ${s.toreGast}`}</div><div>{s.gast}</div></div>
								<div class="kick mittig">
									{#if s.phase === 'geplant'}Anpfiff {uhrzeit(s.prognose)} {@render spaet(s)}{:else}{phasenName(s)} · <span class="clock">{s.phase === '4m' ? `${s.viererHeim ?? 0} : ${s.viererGast ?? 0}` : u.text}</span>{/if}
								</div>
								<div class="nx">
									{#each f.naechste.slice(0, 2) as n (n.id)}<div>{uhrzeit(n.prognose)} {@render spaet(n as Sp)} · {n.heimKurz} – {n.gastKurz} <span class="gtag">{n.gruppe}</span></div>{:else}<div>Danach keine Spiele</div>{/each}
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{:else if seite === 'plan'}
				<table>
					<thead><tr><th>Zeit</th>{#if mehrFelder}<th>Feld</th>{/if}<th>Gruppe</th><th>Begegnung</th></tr></thead>
					<tbody>
						{#each plan as zl, i (i)}
							{#if zl.art === 'pause'}
								<tr class="brk"><td>{zl.p.beginn}</td><td colspan={mehrFelder ? 3 : 2}>{zl.p.name} · {zl.p.dauer} min</td></tr>
							{:else}
								<tr><td class="t">{uhrzeit(zl.s.prognose)} {@render spaet(zl.s)}</td>{#if mehrFelder}<td>Feld {zl.s.feld}</td>{/if}<td>{zl.s.gruppe}</td><td>{zl.s.heim} – {zl.s.gast}</td></tr>
							{/if}
						{:else}
							<tr><td colspan="4">Alle Spiele sind gespielt.</td></tr>
						{/each}
					</tbody>
				</table>
			{:else if gruppe?.ko}
				<table>
					<tbody>
						{#each stand.spiele.filter((s) => s.gruppeId === gruppe.id).sort((a, b) => a.prognose - b.prognose) as s (s.id)}
							<tr class:hl={s.status === 'laeuft'}><td class="t">{s.status === 'laeuft' ? 'live' : uhrzeit(s.prognose)}</td><td>{s.titel}</td><td>{s.heim} – {s.gast}</td><td class="n"><b>{s.gestrichen ? 'gestrichen' : s.status === 'geplant' ? '' : ergebnis(s)}</b></td></tr>
						{/each}
					</tbody>
				</table>
			{:else if gruppe}
				{@const tab = stand.tabellen[gruppe.id] ?? []}
				{@const spiele = stand.spiele.filter((s) => s.gruppeId === gruppe.id)}
				{@const laufend = spiele.filter((s) => s.status === 'laeuft')}
				{@const fertig = spiele.filter((s) => s.status === 'beendet' && !s.gestrichen).sort((a, b) => b.start - a.start).slice(0, 6)}
				{@const naechste = spiele.filter((s) => s.status === 'geplant' && zaehlt(s)).sort((a, b) => a.prognose - b.prognose).slice(0, 5)}
				<div class="zwei">
					<div>
						<div class="kick">Tabelle</div>
						<table>
							<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="n">Sp</th><th class="n">S</th><th class="n">U</th><th class="n">N</th><th class="n">Tore</th><th class="n">Pkt</th></tr></thead>
							<tbody>
								{#each tab as zeile, i (zeile.mannschaftId)}
									<tr class:dq={zeile.dq}><td>{zeile.dq ? '–' : `${i + 1}.`}</td><td>{zeile.name}{#if zeile.dq} (disq.){/if}</td><td class="n">{zeile.spiele}</td><td class="n">{zeile.siege}</td><td class="n">{zeile.unentschieden}</td><td class="n">{zeile.niederlagen}</td><td class="n">{zeile.tore}:{zeile.gegentore}</td><td class="n"><b>{zeile.punkte}</b></td></tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="rechts">
						<div>
							<div class="kick">Ergebnisse</div>
							<table>
								<tbody>
									{#each laufend as s (s.id)}<tr class="hl"><td>live</td><td>{s.heimKurz} – {s.gastKurz}</td><td class="n">{s.toreHeim} : {s.toreGast}</td></tr>{/each}
									{#each fertig as s (s.id)}<tr><td>{s.titel}</td><td>{s.heimKurz} – {s.gastKurz}</td><td class="n"><b>{ergebnis(s)}</b></td></tr>{/each}
									{#if !laufend.length && !fertig.length}<tr><td colspan="3">Noch keine Ergebnisse</td></tr>{/if}
								</tbody>
							</table>
						</div>
						<div>
							<div class="kick">Nächste Spiele</div>
							<table>
								<tbody>
									{#each naechste as s (s.id)}<tr><td class="t">{uhrzeit(s.prognose)} {@render spaet(s)}</td>{#if mehrFelder}<td>Feld {s.feld}</td>{/if}<td>{s.heimKurz} – {s.gastKurz}</td></tr>{:else}<tr><td colspan="3">Alle Spiele gespielt</td></tr>{/each}
								</tbody>
							</table>
						</div>
					</div>
				</div>
			{/if}
		</div>

		<div class="fuss">
			<div class="punkte">
				{#each seiten as x, i (x)}<button class:an={i === index} onclick={() => gehe(i)} aria-label={nameDerSeite(x)} title={nameDerSeite(x)}></button>{/each}
			</div>
			<div class="fortschritt"><i style="width: {fortschritt}%"></i></div>
			{#if stand.ende.prognose !== null}
				<span class="kick">Turnierende voraussichtlich {uhrzeit(stand.ende.prognose)}{#if stand.ende.plan !== null && stand.ende.prognose - stand.ende.plan >= 1}<span class="dly">+{stand.ende.prognose - stand.ende.plan} min</span>{/if}</span>
			{/if}
			<div class="qr"><img src="/runden/{data.rundeId}/qr.svg" alt="QR-Code zur Fan-App" /><span>Fan-App</span></div>
		</div>
	{/if}
</div>

<style>
	:global(body.vollbild .wrap > header) { display: none; }
	:global(body.vollbild) { background: #0c1e44; }
	:global(body.vollbild .wrap) { max-width: none; padding: 0; }
	.info { position: relative; min-height: 100vh; background: #0c1e44; color: #fff; padding: clamp(14px, 2.5vw, 32px); display: flex; flex-direction: column; gap: 18px; font-size: clamp(14px, 1.5vw, 20px); }
	.steuer { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.steuer button, .steuer select { background: #132a5c; color: #fff; border: 1px solid #2a3f6e; }
	.steuer button.p { background: #f2b33d; color: #0c1e44; border-color: #f2b33d; }
	.steuer label { display: inline-flex; gap: 6px; align-items: center; color: #9dbef7; font-size: 13px; }
	.punkt { width: 10px; height: 10px; border-radius: 50%; background: #7bd3a0; margin-left: auto; }
	.punkt.weg { background: #ff6b5b; }
	.kick { color: #9dbef7; text-transform: uppercase; letter-spacing: 0.1em; font-size: 0.75em; }
	.mittig { text-align: center; }
	.kopf { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2px solid #2a3f6e; padding-bottom: 12px; }
	h2 { font-family: var(--display); font-weight: 800; font-size: clamp(32px, 4.5vw, 64px); margin: 0; color: #fff; }
	.uhrzeit { display: flex; flex-direction: column; align-items: flex-end; }
	.uhrzeit b { font-family: var(--mono); font-size: clamp(28px, 3.5vw, 52px); color: #f2b33d; }
	.inhalt { flex: 1; min-height: 0; }
	.felder { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
	.fbox { background: #132a5c; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 12px; }
	.vs { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; text-align: center; font-family: var(--display); font-weight: 600; font-size: clamp(22px, 2.8vw, 40px); }
	.sc { font-weight: 800; font-size: 1.6em; color: #fff; }
	.clock { font-family: var(--mono); color: #f2b33d; font-size: 1.3em; letter-spacing: 0; }
	.gross { font-family: var(--display); font-size: 2em; }
	.nx { display: flex; flex-direction: column; gap: 4px; color: #cfe0fb; border-top: 1px solid #2a3f6e; padding-top: 8px; }
	.gtag { font-size: 0.7em; background: #1f3a73; color: #9dbef7; border-radius: 4px; padding: 1px 6px; margin-left: 4px; }
	table { width: 100%; border-collapse: collapse; font-size: inherit; }
	th { color: #9dbef7; text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.7em; text-align: left; padding: 6px 8px; border-bottom: 1px solid #2a3f6e; }
	td { padding: 8px; border-bottom: 1px solid #1f3a73; color: #fff; }
	td.n, th.n { text-align: right; }
	td.t { font-family: var(--mono); white-space: nowrap; }
	tr.brk td { color: #f2c46a; font-style: italic; background: #1a2f5e; }
	tr.hl td { color: #f2b33d; font-weight: 600; }
	tr.dq td { color: #8fa3c8; }
	.dly { display: inline-block; margin-left: 6px; font-size: 0.75em; font-weight: 700; color: #0c1e44; background: #f2c46a; border-radius: 4px; padding: 0 5px; font-family: var(--body); }
	.zwei { display: grid; gap: 28px; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); }
	.rechts { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
	@media (max-width: 900px) { .zwei { grid-template-columns: minmax(0, 1fr); } }
	.fuss { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; border-top: 2px solid #2a3f6e; padding-top: 12px; }
	.punkte { display: flex; gap: 6px; }
	.punkte button { width: 12px; height: 12px; padding: 0; border-radius: 50%; background: #2a3f6e; border: 0; }
	.punkte button.an { background: #f2b33d; }
	.fortschritt { flex: 1; min-width: 80px; height: 4px; background: #1f3a73; border-radius: 2px; overflow: hidden; }
	.fortschritt i { display: block; height: 100%; background: #f2b33d; }
	.qr { width: 92px; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; color: #9dbef7; }
	.qr img { width: 100%; background: #fff; border-radius: 4px; padding: 3px; }
	.mitte { font-family: var(--display); font-size: 40px; text-align: center; margin-top: 20vh; }
	.blitz { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; font-family: var(--display); font-weight: 800; font-size: clamp(40px, 8vw, 120px); text-transform: uppercase; color: #0c1e44; animation: blink 0.5s steps(2) 8; }
	.fc1 { background: #f2b33d; } .fc2 { background: #4fc3f7; } .fc3 { background: #f48fb1; }
	@keyframes blink { 50% { opacity: 0.25; } }
	@media (prefers-reduced-motion: reduce) { .blitz { animation: none; } }
</style>
