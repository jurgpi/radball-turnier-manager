<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { abschnitt, anzeige, mmss, phasenName, type Phase } from '#lib/domain/uhr.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { liveVerbindung, sendeAktion } from '#lib/client/live.svelte.ts';
	import { signalTon, tonAktivieren, tonBereit } from '#lib/client/buzzer.ts';
	import { darf } from '#lib/rollen.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let feld = $state(data.feld);
	let tonAn = $state(false);
	let fehler = $state('');
	let bestaetigeEnde = $state(false);
	let beschaeftigt = $state(false);
	let sonderfall = $state<null | 'streichen' | 'heim' | 'gast'>(null);
	const darfKorrigieren = $derived(darf(data.benutzer?.rolle, 'ergebnisse'));

	try {
		tonAn = localStorage.getItem('radball-ton') === '1';
	} catch {
		/* kein Speicher */
	}

	const live = liveVerbindung(data.rundeId, (s) => {
		if (tonAn && s.feld === feld) signalTon(s.art, s.feld);
	});
	const z = live.zustand;
	onMount(live.start);
	onDestroy(live.stopp);

	const stand = $derived(z.stand);
	const feldDaten = $derived(stand?.felder.find((f) => f.feld === feld) ?? null);
	const spiel = $derived(feldDaten?.spiel ?? null);
	const uhr = $derived(
		spiel
			? anzeige({ phase: spiel.phase as Phase, gelaufenMs: spiel.gelaufenMs, laeuftSeit: spiel.laeuftSeit, pauseSeit: spiel.pauseSeit, halbzeitMin: spiel.halbzeitMin, pauseMin: spiel.pauseMin, ggMin: spiel.ggMin }, z.jetzt)
			: null
	);
	const ereignisse = $derived(spiel ? (stand?.ereignisse ?? []).filter((e) => e.spielId === spiel.id).reverse() : []);
	const band = $derived(z.signale.find((s) => s.feld === feld && s.bis > Date.now()) ?? null);
	const mehrFelder = $derived((stand?.runde.felder ?? 1) > 1);

	async function los(aktion: Record<string, unknown>) {
		if (!spiel || beschaeftigt) return;
		if (tonAn) tonAktivieren();
		beschaeftigt = true;
		fehler = (await sendeAktion(spiel.id, aktion)) ?? '';
		beschaeftigt = false;
	}
	function tonUmschalten() {
		tonAn = !tonAn;
		if (tonAn) {
			tonAktivieren();
			setTimeout(() => signalTon('anpfiff', feld), 150);
		}
		try {
			localStorage.setItem('radball-ton', tonAn ? '1' : '0');
		} catch {
			/* egal */
		}
	}
	const letzterAbschnitt = $derived(!!spiel && (spiel.phase === 'h2' || (spiel.phase === 'h1' && spiel.halbzeiten === 1)));
	const vierer = $derived(spiel?.phase === '4m');
	// K.-o.-Spiel ohne Sieger: erst Golden Goal, dann 4-Meter-Schießen
	const remis = $derived(!!spiel?.ko && spiel.toreHeim === spiel.toreGast && (spiel.viererHeim ?? 0) === (spiel.viererGast ?? 0));
	const abgelaufen = $derived(!!uhr && !uhr.laeuft && uhr.restMs === 0 && (letzterAbschnitt || spiel?.phase === 'gg'));
	// Spiel entschieden und Zeit aus: Hauptknopf führt zum Beenden statt zum Weiterlaufen
	const zeitAus = $derived(!!spiel && !remis && (abgelaufen || vierer || spiel.phase === 'gg'));
	const weiterMit = $derived(!spiel || !remis || !abgelaufen ? '' : letzterAbschnitt && spiel.ggMin > 0 ? 'Golden Goal starten' : '4-Meter-Schießen');
	function hauptknopf() {
		if (!spiel || !uhr) return;
		if (zeitAus) bestaetigeEnde = true;
		else if (uhr.laeuft && spiel.phase !== 'hp') los({ art: 'stopp' });
		else los({ art: 'start' });
	}
	const hauptText = $derived(
		!spiel || !uhr ? '' : zeitAus ? 'Spiel beenden' : weiterMit ? weiterMit : vierer ? 'Treffer eintragen' : spiel.phase === 'geplant' ? 'Anpfiff' : spiel.phase === 'hp' ? '2. Halbzeit starten' : uhr.laeuft ? 'Stopp' : 'Weiter'
	);
	function taste(e: KeyboardEvent) {
		const ziel = e.target as HTMLElement;
		if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(ziel.tagName)) return;
		if (e.code === 'Space') {
			e.preventDefault();
			hauptknopf();
		} else if (e.key === 'h' || e.key === 'H') los({ art: 'hupe' });
	}
	const seiten = $derived(spiel ? [{ seite: 'heim' as const, nm: spiel.heim, tore: spiel.toreHeim, vm: spiel.viererHeim ?? 0 }, { seite: 'gast' as const, nm: spiel.gast, tore: spiel.toreGast, vm: spiel.viererGast ?? 0 }] : []);
	const seiteName = (s: string) => (s === 'heim' ? spiel?.heimKurz : spiel?.gastKurz);
</script>

<svelte:window onkeydown={taste} />

<div class="page touch">
	<div class="bar">
		<a href="/runden/{data.rundeId}" class="btn sm">← Planung</a>
		<a href="/runden/{data.rundeId}/tafel?feld={feld}" class="btn sm" target="_blank" rel="noopener">Anzeigetafel öffnen</a>
		<span class="sp"></span>
		<span class="pill {z.verbunden ? 'l' : 'x'}">{z.verbunden ? 'verbunden' : 'keine Verbindung'}</span>
		<button class="sm {tonAn && tonBereit() ? 'p' : ''}" onclick={tonUmschalten}>{tonAn ? 'Ton an' : 'Ton an diesem Gerät aktivieren'}</button>
	</div>
	<div class="bar">
		<h1>Wettkampfgericht</h1>
		{#if mehrFelder}
			<span class="sp"></span>
			{#each stand?.felder ?? [] as f (f.feld)}<button class={feld === f.feld ? 'p' : ''} onclick={() => (feld = f.feld)}>Feld {f.feld}</button>{/each}
		{/if}
	</div>
	{#if fehler}<p class="err" role="alert">{fehler}</p>{/if}
	{#if stand?.halle && !stand.halle.online}
		<p class="offline" role="status">
			<b>Ohne Internet</b> – Eingaben werden am Hallen-Laptop gespeichert und an den Server übertragen, sobald er wieder erreichbar ist{stand.halle.offen ? ` (${stand.halle.offen} ${stand.halle.offen === 1 ? 'Spiel wartet' : 'Spiele warten'})` : ''}.
		</p>
	{:else if stand?.halle?.offen}
		<p class="pill n" role="status">Übertrage Änderungen aus der Halle …</p>
	{/if}

	{#if !stand}
		<p class="sub">Verbinde …</p>
	{:else if !spiel || !uhr}
		<div class="panel"><h3>Alle Spiele{mehrFelder ? ` auf Feld ${feld}` : ''} sind beendet.</h3></div>
	{:else}
		<p class="sub">{spiel.gruppe} · {spiel.titel} · Plan {uhrzeit(spiel.start)}{#if spiel.status === "geplant" && spiel.prognose !== spiel.start}{" · "}voraussichtlich <b>{uhrzeit(spiel.prognose)}</b>{/if} · {#if spiel.halbzeiten === 1}{spiel.halbzeitMin} min{#if spiel.ko}, bei Gleichstand {spiel.ggMin ? `Golden Goal ${spiel.ggMin} min, dann ` : ''}4-Meter-Schießen{/if}{:else}2 × {spiel.halbzeitMin} min, Pause {spiel.pauseMin} min{/if}</p>
		<div class="court">
			<div class="timerbox">
				{#if band}<div class="band fc{feld}" role="status">{band.text}</div>{/if}
				<div class="phase">{phasenName(spiel)}</div>
				<div class="uhr" class:warn={uhr.art === 'spiel' && uhr.restMs > 0 && uhr.restMs <= 60_000} class:crit={uhr.art === 'spiel' && uhr.restMs > 0 && uhr.restMs <= 10_000} class:aus={uhr.art === 'spiel' && uhr.restMs === 0}>{uhr.text}</div>
				<div class="bar mitte">
					<button class="p gross" disabled={beschaeftigt || !spiel.bereit || (vierer && remis)} onclick={hauptknopf}>{hauptText}</button>
					{#if spiel.phase === 'h1' || spiel.phase === 'h2' || spiel.phase === 'gg'}
						<button onclick={() => los({ art: 'korrektur', ms: -10_000 })}>−10 s</button>
						<button onclick={() => los({ art: 'korrektur', ms: 10_000 })}>+10 s</button>
					{/if}
					{#if spiel.phase === 'h1' && spiel.halbzeiten !== 1}<button onclick={() => los({ art: 'halbzeit' })}>Halbzeit</button>{/if}
					{#if letzterAbschnitt && !zeitAus && !remis}<button onclick={() => (bestaetigeEnde = true)}>Spiel beenden</button>{/if}
					<button class="hupe" onclick={() => los({ art: 'hupe' })}>Hupe jetzt</button>
				</div>
				{#if !spiel.bereit}<div class="bestaetigen">Die Mannschaften stehen noch nicht fest. Bei Gleichstand in der Gruppe im <a href="/runden/{data.rundeId}/spielplan">Spielplan</a> festlegen.</div>{/if}
				<div class="hinweis">Leertaste oder USB-Buzzer: Start / Stopp · Taste H: Hupe</div>
				{#if bestaetigeEnde}
					<div class="bestaetigen">
						Spiel mit {spiel.toreHeim} : {spiel.toreGast}{vierer ? ` (4-Meter-Schießen ${spiel.viererHeim ?? 0} : ${spiel.viererGast ?? 0})` : ''} beenden und Ergebnis sperren?
						<button class="p" onclick={() => { bestaetigeEnde = false; los({ art: 'ende' }); }}>Ja, beenden</button>
						<button onclick={() => (bestaetigeEnde = false)}>Abbrechen</button>
					</div>
				{/if}
				<div class="seiten">
					{#each seiten as { seite, nm, tore, vm } (seite)}
						<div class="seite">
							<div class="team">{nm}</div>
							<div class="tore">{tore}</div>
							{#if vierer}<div class="vierer">4-m-Treffer: <b>{vm}</b></div>{/if}
							<div class="bar mitte">
								<button class="tor" onclick={() => los({ art: 'tor', seite })}>{vierer ? 'Treffer +' : 'Tor +'}</button>
								<button class="minus" aria-label={vierer ? 'Treffer abziehen' : 'Tor abziehen'} onclick={() => los({ art: 'torMinus', seite })}>−</button>
							</div>
							<div class="strafen">
								{#each ['Verwarnung', '4-m-Strafstoß', 'Ausschluss'] as d (d)}
									<button class="strafe" onclick={() => los({ art: 'strafe', seite, detail: d })}>{d === '4-m-Strafstoß' ? '4-m' : d}</button>
								{/each}
							</div>
						</div>
					{/each}
				</div>
				{#if darfKorrigieren}
					<!-- Sonderfall gehört zum aktuellen Spiel: deshalb hier im Spielkasten, mit Namen, abgesetzt von den Tor-Knöpfen -->
					<div class="sonderbox">
						<div class="sonderkopf">Sonderfall für dieses Spiel · {spiel.heimKurz} – {spiel.gastKurz}</div>
						{#if sonderfall}
							<div class="bestaetigen">
								{#if sonderfall === 'streichen'}
									{spiel.heim} – {spiel.gast} {spiel.status === 'laeuft' ? 'abbrechen und streichen' : 'streichen'}? {spiel.ko ? 'Für das nächste Spiel muss die Mannschaft dann im Spielplan festgelegt werden.' : 'Das Spiel zählt dann nicht für die Tabelle.'}
								{:else}
									{sonderfall === 'heim' ? spiel.heim : spiel.gast} nicht angetreten? {sonderfall === 'heim' ? spiel.gast : spiel.heim} gewinnt laut Wertung der Runde.
								{/if}
								<button class="p" onclick={() => { const s = sonderfall; sonderfall = null; los(s === 'streichen' ? { art: 'streichen' } : { art: 'nichtAngetreten', seite: s }); }}>Ja</button>
								<button onclick={() => (sonderfall = null)}>Nein</button>
							</div>
						{:else}
							<div class="sonder">
								{#if spiel.phase === 'geplant' && spiel.bereit}
									<button onclick={() => (sonderfall = 'heim')}>{spiel.heimKurz} nicht angetreten</button>
									<button onclick={() => (sonderfall = 'gast')}>{spiel.gastKurz} nicht angetreten</button>
								{/if}
								<button class="weg" onclick={() => (sonderfall = 'streichen')}>{spiel.phase === 'geplant' ? 'Spiel streichen' : 'Spiel abbrechen und streichen'}</button>
							</div>
							<div class="hinweis">Aufheben und Disqualifikation: im <a href="/runden/{data.rundeId}/spielplan">Spielplan</a></div>
						{/if}
					</div>
				{/if}
			</div>

			<div class="panel">
				<div class="bar"><h3>Spielprotokoll</h3><span class="sp"></span><button class="sm" disabled={!ereignisse.length} onclick={() => los({ art: 'rueckgaengig' })}>Letzte Eingabe rückgängig</button></div>
				{#each ereignisse as e (e.id)}
					<div class="row"><span>{e.halbzeit === 4 ? '' : `${mmss(e.spielzeitMs)} · `}{abschnitt(e.halbzeit, spiel.halbzeiten)}</span><span>{e.art === 'tor' ? 'Tor' : e.detail} {seiteName(e.seite)}</span></div>
				{:else}<p class="sub">Noch keine Ereignisse.</p>{/each}
				<h3>Als Nächstes</h3>
					{#if feldDaten?.naechste.length}
					<div class="naechste">
						<span class="kopfz">Plan</span><span class="kopfz">Neu</span><span class="kopfz">Spiel</span><span class="kopfz"></span>
						{#each feldDaten.naechste as n (n.id)}
							{@const v = n.prognose - n.start}
							<span class="zt" class:alt={v !== 0}>{uhrzeit(n.start)}</span>
							<span class="zt">{#if v !== 0}<b class:spaet={v > 0}>{uhrzeit(n.prognose)}</b>{:else}–{/if}</span>
							<span>{n.heimKurz} – {n.gastKurz}</span>
							<span class="pill n">{n.gruppe}</span>
						{/each}
					</div>
				{:else}<p class="sub">Keine weiteren Spiele.</p>{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.offline { background: var(--warn-bg); color: var(--warn); border-radius: 8px; padding: 10px 12px; font-size: 14px; margin: 0; }
	.sonderbox { width: 100%; border-top: 1px solid #2a3f6e; margin-top: 6px; padding-top: 12px; display: flex; flex-direction: column; gap: 8px; align-items: center; }
	.sonderkopf { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #9dbef7; }
	.sonder { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
	.sonder button { min-height: 44px; }
	.timerbox .sonder button.weg { background: transparent; color: #ff8a7d; border-color: #ff8a7d; }
	.sonderbox .hinweis a { color: #9dbef7; }
	.naechste { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; gap: 6px 12px; align-items: center; font-size: 14px; }
	.naechste > span { padding-block: 3px; }
	.kopfz { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--grau); }
	.zt { font-family: var(--mono); font-variant-numeric: tabular-nums; }
	.zt.alt { color: var(--grau); text-decoration: line-through; }
	.spaet { color: var(--warn); }
	.court { display: grid; gap: 16px; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); }
	@media (max-width: 1100px) { .court { grid-template-columns: minmax(0, 1fr); } }
	.timerbox { position: relative; background: #0c1e44; color: #fff; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 12px; align-items: center; text-align: center; }
	.phase { font-size: 13px; letter-spacing: 0.1em; text-transform: uppercase; color: #9dbef7; }
	.uhr { font-family: var(--mono); font-weight: 700; font-size: clamp(64px, 12vw, 104px); line-height: 1; color: #f2b33d; font-variant-numeric: tabular-nums; }
	.uhr.warn { color: #ffb547; }
	.uhr.crit { color: #ff6b5b; }
	.uhr.aus { color: #ff8a7a; animation: blink 1s steps(2) infinite; }
	@keyframes blink { 50% { opacity: 0.35; } }
	@media (prefers-reduced-motion: reduce) { .uhr.aus { animation: none; } }
	.mitte { justify-content: center; }
	.touch button { min-height: 48px; padding: 10px 16px; font-size: 15px; touch-action: manipulation; user-select: none; }
	.touch button:active { transform: scale(0.96); }
	.timerbox button { background: #132a5c; border-color: transparent; color: #fff; min-height: 56px; }
	.timerbox button.p, .timerbox button.gross { background: #f2b33d; color: #0c1e44; }
	.timerbox button.gross { min-height: 72px; min-width: 200px; font-size: 22px; }
	.timerbox button.hupe { background: rgba(255, 107, 91, 0.16); color: #ff8a7a; }
	.hinweis { font-size: 12px; color: #9dbef7; }
	.seiten { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; width: 100%; }
	@media (max-width: 560px) { .seiten { grid-template-columns: minmax(0, 1fr); } }
	.seite { background: #132a5c; border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 12px; align-items: center; min-width: 0; }
	.team { font-family: var(--display); font-weight: 600; font-size: 20px; }
	.tore { font-family: var(--display); font-weight: 800; font-size: 72px; line-height: 1; }
	.timerbox button.tor { background: #fff; color: #0c1e44; width: 140px; min-height: 72px; font-size: 22px; font-weight: 700; }
	.timerbox button.minus { background: transparent; border: 1px solid #3b5590; min-height: 72px; min-width: 56px; font-size: 26px; }
	.vierer { font-size: 18px; color: #f2b33d; }
	.bestaetigen a { color: inherit; }
	.strafen { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.75fr) minmax(0, 1.2fr); gap: 8px; width: 100%; }
	.timerbox button.strafe { background: #0c1e44; border: 1px solid #2a3f6e; font-size: 13px; padding: 4px 6px; min-height: 52px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.band { position: absolute; inset: 0 0 auto 0; padding: 8px 12px; border-radius: 14px 14px 0 0; font-family: var(--display); font-weight: 800; font-size: 26px; text-transform: uppercase; color: #0c1e44; z-index: 2; }
	.fc1 { background: #f2b33d; } .fc2 { background: #4fc3f7; } .fc3 { background: #f48fb1; }
	.bestaetigen { background: #fcf1d8; color: #8a5a00; border-radius: 8px; padding: 10px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
</style>
