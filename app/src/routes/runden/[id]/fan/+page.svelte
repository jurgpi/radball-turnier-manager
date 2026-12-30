<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { anzeige, phasenName, type Phase } from '#lib/domain/uhr.ts';
	import { hhmm, uhrzeit } from '#lib/domain/zeitplan.ts';
	import { tagesMinuten } from '#lib/domain/ablauf.ts';
	import { liveVerbindung } from '#lib/client/live.svelte.ts';
	import type { LiveStand } from '#lib/server/live.ts';
	import Icon, { type IconName } from '#lib/Icon.svelte';
	import { rundenTitel } from '#lib/runde.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	const rundeId = data.rundeId;
	const live = liveVerbindung(rundeId, () => {});
	const z = live.zustand;

	type Tab = 'meine' | 'live' | 'zeitplan' | 'turnier' | 'teams';
	let tab = $state<Tab>('meine');
	let favoriten = $state<number[]>([]);
	let gruppenFilter = $state<number | 'alle'>('alle');
	let gespeichert = $state<{ stand: LiveStand; zeit: number } | null>(null);
	let installieren = $state<(() => Promise<void>) | null>(null);
	let installiert = $state(false);
	let ios = $state(false);

	const SPEICHER = `radball-fan-stand-${rundeId}`;
	const lies = <T,>(k: string, w: T): T => {
		try {
			const s = localStorage.getItem(k);
			return s ? (JSON.parse(s) as T) : w;
		} catch {
			return w;
		}
	};
	const schreib = (k: string, w: unknown) => {
		try {
			localStorage.setItem(k, JSON.stringify(w));
		} catch {
			/* Speicher voll oder gesperrt – egal */
		}
	};

	onMount(() => {
		favoriten = lies<number[]>('radball-favoriten', []);
		gespeichert = lies<{ stand: LiveStand; zeit: number } | null>(SPEICHER, null);
		if (!favoriten.length) tab = 'live';
		document.body.classList.add('fanapp');
		live.start();
		installiert = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
		ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
		const vorschlag = (e: Event) => {
			e.preventDefault();
			const ev = e as Event & { prompt: () => Promise<void> };
			installieren = async () => {
				await ev.prompt();
				installieren = null;
			};
		};
		addEventListener('beforeinstallprompt', vorschlag);
		addEventListener('appinstalled', () => (installiert = true));
		if ('serviceWorker' in navigator)
			navigator.serviceWorker
				.register('/fan-sw.js', { scope: '/runden/' })
				.then(() => erinnerungPruefen())
				.catch(() => (erinnerung = 'nicht-moeglich'));
		else erinnerung = 'nicht-moeglich';
		return () => removeEventListener('beforeinstallprompt', vorschlag);
	});
	onDestroy(() => {
		live.stopp();
		document.body.classList.remove('fanapp');
	});

	// aktuellen Stand merken, damit die App ohne Netz den letzten Stand zeigt
	$effect(() => {
		if (z.stand) schreib(SPEICHER, { stand: z.stand, zeit: Date.now() });
	});
	const stand = $derived(z.stand ?? gespeichert?.stand ?? null);
	const veraltet = $derived(!z.stand && !!gespeichert);

	type Sp = LiveStand['spiele'][number];
	const istFav = (id: number) => favoriten.includes(id);
	function favUmschalten(id: number) {
		favoriten = istFav(id) ? favoriten.filter((x) => x !== id) : [...favoriten, id];
		schreib('radball-favoriten', favoriten);
		if (erinnerung === 'an') void erinnerungMelden(); // Server kennt dann die neuen Favoriten
	}

	// ---------- Erinnerung 10 Minuten vor dem Spiel (Web Push) ----------
	// aus | an | nicht-moeglich (Browser kann es nicht) | verweigert (Benachrichtigungen blockiert) | nicht-eingerichtet (Server)
	let erinnerung = $state<'aus' | 'an' | 'nicht-moeglich' | 'verweigert' | 'nicht-eingerichtet' | 'laedt'>('aus');
	let erinnerungFehler = $state('');
	const pushMoeglich = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
	const schluesselBytes = (b64: string) => {
		const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
		return Uint8Array.from(s, (c) => c.charCodeAt(0));
	};
	async function erinnerungMelden(abo?: PushSubscription | null) {
		const reg = await navigator.serviceWorker.ready;
		const a = abo ?? (await reg.pushManager.getSubscription());
		if (!a) return;
		await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ abo: a.toJSON(), mannschaften: favoriten }) });
	}
	async function erinnerungUmschalten() {
		erinnerungFehler = '';
		if (erinnerung === 'an') {
			erinnerung = 'laedt';
			const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
			if (abo) {
				await fetch('/api/push', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: abo.endpoint }) });
				await abo.unsubscribe();
			}
			erinnerung = 'aus';
			return;
		}
		if (!pushMoeglich()) return void (erinnerung = 'nicht-moeglich');
		erinnerung = 'laedt';
		try {
			const r = await fetch('/api/push');
			if (!r.ok) return void (erinnerung = 'nicht-eingerichtet');
			const { schluessel } = (await r.json()) as { schluessel: string };
			if ((await Notification.requestPermission()) !== 'granted') return void (erinnerung = 'verweigert');
			const reg = await navigator.serviceWorker.ready;
			const abo = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselBytes(schluessel) }));
			await erinnerungMelden(abo);
			erinnerung = 'an';
		} catch (e) {
			erinnerung = 'aus';
			erinnerungFehler = `Erinnerung konnte nicht eingeschaltet werden (${(e as Error).message}).`;
		}
	}
	async function erinnerungPruefen() {
		if (!pushMoeglich()) return void (erinnerung = 'nicht-moeglich');
		if (Notification.permission === 'denied') return void (erinnerung = 'verweigert');
		try {
			const reg = await navigator.serviceWorker.getRegistration('/runden/');
			const abo = await reg?.pushManager.getSubscription();
			erinnerung = abo ? 'an' : 'aus';
			if (abo) void erinnerungMelden(abo); // Favoriten am Server auffrischen
		} catch {
			erinnerung = 'aus';
		}
	}
	const jetztMin = $derived(tagesMinuten(z.jetzt, hhmm(stand?.runde.beginn ?? '09:00')));
	const mehrFelder = $derived((stand?.runde.felder ?? 1) > 1);
	const sortiert = $derived(stand ? [...stand.spiele].sort((a, b) => a.prognose - b.prognose || a.feld - b.feld) : []);
	const meine = $derived(sortiert.filter((s) => istFav(s.heimId) || istFav(s.gastId)));
	const bald = $derived(meine.find((s) => s.status === 'geplant' && !s.gestrichen && !s.nichtAngetreten && s.prognose - jetztMin >= 0 && s.prognose - jetztMin <= 20));
	const uhrVon = (s: Sp) => anzeige({ phase: s.phase as Phase, gelaufenMs: s.gelaufenMs, laeuftSeit: s.laeuftSeit, pauseSeit: s.pauseSeit, halbzeitMin: s.halbzeitMin, pauseMin: s.pauseMin, ggMin: s.ggMin }, z.jetzt);
	const spaet = (s: Sp) => (s.status === 'geplant' ? s.prognose - s.start : 0);
	const favName = (s: Sp) => (istFav(s.heimId) ? s.heim : s.gast);
	const datum = (d: string) => {
		const t = new Date(`${d}T12:00:00`);
		return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
	};
	const zeitText = (ms: number) => new Date(ms).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' });

	const NAV: [Tab, IconName, string][] = [
		['meine', 'stern', 'Meine'],
		['live', 'live', 'Live'],
		['zeitplan', 'uhr', 'Zeitplan'],
		['turnier', 'tabelle', 'Turnier'],
		['teams', 'team', 'Teams']
	];
</script>

<svelte:head>
	<title>{stand ? `${rundenTitel(stand.runde, ' ')} · Radball` : 'Radball live'}</title>
	<link rel="manifest" href="/runden/{rundeId}/fan/manifest.webmanifest" />
	<meta name="theme-color" content="#1f4d9a" />
</svelte:head>

{#snippet stern(id: number, name: string)}
	{#if id > 0}<button class="stern" class:an={istFav(id)} onclick={() => favUmschalten(id)} aria-label={istFav(id) ? `${name} nicht mehr folgen` : `${name} folgen`} aria-pressed={istFav(id)}><Icon name="stern" groesse={22} voll={istFav(id)} /></button>{/if}
{/snippet}

{#snippet karte(s: Sp)}
	{@const laeuft = s.status === 'laeuft'}
	{@const fertig = s.status === 'beendet'}
	{@const v = spaet(s)}
	{@const bis = Math.round(s.prognose - jetztMin)}
	<div class="karte" class:laeuft class:weg={s.gestrichen}>
		<div class="oben">
			<span>
				{#if v >= 1}<s>{uhrzeit(s.start)}</s> <b class="neu">{uhrzeit(s.prognose)}</b>{:else}<b>{uhrzeit(s.prognose)}</b>{/if}
				· {mehrFelder ? `Feld ${s.feld} · ` : ''}{s.gruppe}{s.ko ? ` · ${s.titel}` : ''}
			</span>
			<span>
				{#if s.gestrichen}<span class="pill x">gestrichen</span>
				{:else if s.nichtAngetreten}<span class="pill d">nicht angetreten</span>
				{:else if fertig}<span class="pill n">{s.entscheidung === 'gg' ? 'nach Golden Goal' : s.entscheidung === '4m' ? 'nach 4-Meter-Schießen' : 'Endstand'}</span>
				{:else if laeuft}<span class="pill l">{phasenName(s)} · {uhrVon(s).text}</span>
				{:else if v >= 1}<span class="pill d">+{v} min</span>
				{:else if bis > 0 && bis <= 60}<span class="pill n">in {bis} min</span>{/if}
			</span>
		</div>
		{#each [{ id: s.heimId, name: s.heim, tore: s.toreHeim, gegen: s.toreGast, vm: s.viererHeim, vg: s.viererGast }, { id: s.gastId, name: s.gast, tore: s.toreGast, gegen: s.toreHeim, vm: s.viererGast, vg: s.viererHeim }] as m (m.id)}
			<div class="t" class:sieg={fertig && !s.gestrichen && (m.tore > m.gegen || (m.tore === m.gegen && (m.vm ?? 0) > (m.vg ?? 0)))}>
				{@render stern(m.id, m.name)}<span class="name">{m.name}</span>
				{#if !s.gestrichen && (fertig || laeuft)}<span class="sc">{m.tore}{#if m.vm !== null}<small> ({m.vm})</small>{/if}</span>{/if}
			</div>
		{/each}
	</div>
{/snippet}

<div class="app">
	<header class="kopf">
		<div>
			<b>{stand?.runde.bewerb ?? 'Radball'}</b>
			<span>{stand ? `${rundenTitel(stand.runde)} · ${datum(stand.runde.datum)}` : 'Verbinde …'}</span>
		</div>
		<span class="punkt" class:weg={!z.verbunden} title={z.verbunden ? 'live verbunden' : 'keine Verbindung'}></span>
	</header>

	<main class="inhalt">
		{#if veraltet && gespeichert}
			<div class="hinweis">Keine Verbindung – Stand von {zeitText(gespeichert.zeit)} Uhr.</div>
		{/if}
		{#if !installiert && (installieren || ios)}
			<div class="karte installieren">
				<span>Auf den Startbildschirm legen, dann öffnet sich die Turnier-App wie eine normale App.</span>
				{#if installieren}<button class="p sm" onclick={() => installieren?.()}>Installieren</button>
				{:else}<small>iPhone: Teilen <Icon name="teilen" groesse={16} /> → „Zum Home-Bildschirm“</small>{/if}
			</div>
		{/if}

		{#if !stand}
			<p class="leer">Lade Spielplan …</p>
		{:else if tab === 'meine'}
			{#if !favoriten.length}
				<div class="leer">
					<b>Noch keine Favoriten</b>
					<span>Markiere deine Mannschaft mit dem Stern, dann siehst du hier ihre Spiele mit Verspätungen und Ergebnissen.</span>
					<button class="p" onclick={() => (tab = 'teams')}>Mannschaft wählen</button>
				</div>
			{:else}
				{#if bald}
					<div class="hinweis">{favName(bald)} spielt um {uhrzeit(bald.prognose)}{mehrFelder ? ` auf Feld ${bald.feld}` : ''}{spaet(bald) >= 1 ? `, ${spaet(bald)} min später als geplant` : ''}.</div>
				{/if}
				{#each meine as s (s.id)}{@render karte(s)}{:else}<p class="leer">Deine Mannschaften spielen in dieser Runde nicht.</p>{/each}
			{/if}
		{:else if tab === 'live'}
			{#each stand.felder as f (f.feld)}
				{#if mehrFelder}<h3>Feld {f.feld}</h3>{/if}
				{#if f.spiel}
					{@render karte(f.spiel as Sp)}
					{#each f.naechste.slice(0, 2) as n (n.id)}{@render karte(n as Sp)}{/each}
				{:else}<p class="leer">Keine Spiele mehr.</p>{/if}
			{/each}
			{#if stand.ende.prognose !== null}<p class="fuss">Turnierende voraussichtlich {uhrzeit(stand.ende.prognose)} Uhr</p>{/if}
		{:else if tab === 'zeitplan'}
			<div class="chips">
				<button class:an={gruppenFilter === 'alle'} onclick={() => (gruppenFilter = 'alle')}>Alle</button>
				{#each stand.gruppen as g (g.id)}<button class:an={gruppenFilter === g.id} onclick={() => (gruppenFilter = g.id)}>{g.name}</button>{/each}
			</div>
			{#each sortiert.filter((s) => gruppenFilter === 'alle' || s.gruppeId === gruppenFilter) as s (s.id)}{@render karte(s)}{/each}
		{:else if tab === 'turnier'}
			{#each stand.gruppen as g (g.id)}
				{@const spiele = stand.spiele.filter((s) => s.gruppeId === g.id)}
				<details class="gruppe" open={stand.gruppen.length <= 2}>
					<summary><span class="gname">{g.name}</span><span class="pill n">{spiele.filter((s) => s.status === 'beendet').length} / {spiele.length} Spiele</span><Icon name="weiter" /></summary>
					{#if !g.ko}<table>
						<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="n">Sp</th><th class="n">Tore</th><th class="n">Pkt</th></tr></thead>
						<tbody>
							{#each stand.tabellen[g.id] ?? [] as zl, i (zl.mannschaftId)}
								<tr class:fav={istFav(zl.mannschaftId)}><td>{zl.dq ? '–' : `${i + 1}.`}</td><td>{zl.name}{#if zl.dq} (disq.){/if}</td><td class="n">{zl.spiele}</td><td class="n">{zl.tore}:{zl.gegentore}</td><td class="n"><b>{zl.punkte}</b></td></tr>
							{/each}
						</tbody>
					</table>{/if}
					{#if stand.gesamt[g.id]}
						{@const gs = stand.gesamt[g.id]}
						<div class="ergebnisse">
							<b>Gesamtwertung · Runden {gs.abRunde}–{stand.runde.nr}</b>
							<table>
								<tbody>
									{#each gs.zeilen as zl, i (zl.mannschaftId)}
										<tr class:fav={istFav(zl.mannschaftId)}><td>{zl.dq ? '–' : `${i + 1}.`}</td><td>{zl.name}</td><td class="n">{zl.spiele}</td><td class="n">{zl.tore}:{zl.gegentore}</td><td class="n"><b>{zl.punkte}</b></td></tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
					<div class="ergebnisse">
						<b>{g.ko ? 'Spiele' : 'Ergebnisse'}</b>
						{#each [...spiele].sort((a, b) => a.nr - b.nr) as s (s.id)}
							<div class="erg" class:fav={istFav(s.heimId) || istFav(s.gastId)} class:weg={s.gestrichen}>
								<span class="nr">{s.nr}</span>
								<span class="paar" class:umbruch={s.ko}>{#if s.ko}<small class="kot">{s.titel}</small>{/if}{s.heimKurz} – {s.gastKurz}</span>
								<span class="stand">
									{#if s.gestrichen}gestrichen
									{:else if s.status === 'beendet'}<b>{s.ergebnis}</b>{s.nichtAngetreten ? ' w.o.' : ''}
									{:else if s.status === 'laeuft'}<span class="pill l">{s.toreHeim} : {s.toreGast}</span>
									{:else}{uhrzeit(s.prognose)}{/if}
								</span>
							</div>
						{/each}
					</div>
				</details>
			{/each}
			{#if stand.runden.length > 1}
				<h3>Alle Runden · {stand.runde.bewerb}</h3>
				{#each stand.runden as r (r.id)}
					<a class="runde" class:aktuell={r.id === stand.runde.id} href="/runden/{r.id}/fan" data-sveltekit-reload>
						<span>{rundenTitel({ ...r, art: stand.runde.art })}</span><span>{datum(r.datum)}</span>
					</a>
				{/each}
			{/if}
		{:else}
			<p class="sub">Tippe auf den Stern, um einer Mannschaft zu folgen. Die Auswahl bleibt auf diesem Gerät gespeichert.</p>
			<div class="karte erinnerung">
				<div class="zeile">
					<Icon name="glocke" groesse={22} />
					<span><b>Erinnerung 10 Minuten vor dem Spiel</b><small>für deine Favoriten – auch wenn die App geschlossen ist</small></span>
					{#if erinnerung === 'an' || erinnerung === 'aus' || erinnerung === 'laedt'}
						<button class="sm" class:p={erinnerung === 'aus'} disabled={erinnerung === 'laedt'} onclick={erinnerungUmschalten} aria-pressed={erinnerung === 'an'}>
							{erinnerung === 'an' ? 'Ausschalten' : erinnerung === 'laedt' ? '…' : 'Einschalten'}
						</button>
					{/if}
				</div>
				{#if erinnerung === 'an'}<small class="ok">Eingeschaltet{favoriten.length ? '' : ' – wähle unten noch eine Mannschaft'}.</small>{/if}
				{#if erinnerung === 'verweigert'}<small>Benachrichtigungen sind für diese Seite blockiert. In den Einstellungen des Browsers bzw. des Handys erlauben.</small>{/if}
				{#if erinnerung === 'nicht-eingerichtet'}<small>Auf diesem Server sind Erinnerungen noch nicht eingerichtet.</small>{/if}
				{#if erinnerung === 'nicht-moeglich'}
					<small>{ios && !installiert ? 'Auf dem iPhone geht das, sobald die App auf dem Home-Bildschirm liegt (Teilen → „Zum Home-Bildschirm“).' : 'Dieser Browser unterstützt keine Erinnerungen.'}</small>
				{/if}
				{#if erinnerungFehler}<small class="fehler">{erinnerungFehler}</small>{/if}
			</div>
			{#each stand.gruppen.filter((g) => !g.ko) as g (g.id)}
				<h3>{g.name}</h3>
				<div class="teams">
					{#each g.mannschaften as m (m.id)}
						<div class="team" class:an={istFav(m.id)}><span>{m.name}</span>{@render stern(m.id, m.name)}</div>
					{/each}
				</div>
			{/each}
		{/if}
	</main>

	<nav class="leiste" aria-label="Bereiche">
		{#each NAV as [k, icon, label] (k)}
			<button class:an={tab === k} onclick={() => { tab = k; scrollTo(0, 0); }} aria-current={tab === k ? 'page' : undefined}><span class="ic"><Icon name={icon} groesse={22} voll={icon === 'stern' && tab === k} /></span>{label}</button>
		{/each}
	</nav>
</div>

<style>
	:global(body.fanapp .wrap > header) { display: none; }
	:global(body.fanapp .wrap) { max-width: none; padding: 0; }
	/* Versionsangabe über die Navigationsleiste setzen, damit sie „Teams“ nicht überdeckt */
	:global(body.fanapp .version-ecke) { bottom: calc(60px + max(4px, calc(env(safe-area-inset-bottom) - 18px))); }
	.app { max-width: 560px; margin: 0 auto; min-height: 100vh; display: flex; flex-direction: column; background: var(--seite); }
	.kopf { position: sticky; top: 0; z-index: 2; background: var(--band); color: #fff; padding: max(12px, env(safe-area-inset-top)) 16px 12px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
	.kopf div { display: flex; flex-direction: column; }
	.kopf b { font-family: var(--display); font-size: 25px; font-weight: 800; line-height: 1.1; }
	.kopf span { font-size: 13px; opacity: 0.9; }
	.punkt { width: 10px; height: 10px; border-radius: 50%; background: #7bd3a0; flex: none; }
	.punkt.weg { background: #ff8a7d; }
	.inhalt { flex: 1; padding: 12px max(16px, env(safe-area-inset-left)) calc(92px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-right)); display: flex; flex-direction: column; gap: 10px; }
	h3 { margin-top: 12px; }
	.karte { background: var(--karte); border-radius: 12px; padding: 12px 14px 8px; display: flex; flex-direction: column; gap: 2px; border: 1px solid var(--line); }
	/* laufendes Spiel sieht aus wie die Anzeigetafel in der Halle */
	.karte.laeuft { background: #0c1e44; border-color: #0c1e44; color: #fff; padding-bottom: 12px; }
	.karte.laeuft .oben, .karte.laeuft .stern { color: #9dbef7; }
	.karte.laeuft .oben b { color: #fff; }
	.karte.laeuft .oben .pill { background: #f2b33d; color: #0c1e44; font-variant-numeric: tabular-nums; }
	.karte.laeuft .stern.an { color: #d99512; }
	.karte.laeuft .t { font-size: 19px; }
	.karte.laeuft .sc { font-size: 34px; font-weight: 800; color: #fff; }
	.karte.weg { opacity: 0.6; }
	.oben { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--grau); align-items: center; flex-wrap: wrap; }
	.oben b { color: var(--fg); font-family: var(--mono); }
	.oben s { font-family: var(--mono); }
	.oben b.neu { color: var(--warn); }
	.t { display: flex; align-items: center; min-width: 0; font-weight: 500; font-size: 16px; margin-left: -11px; }
	.t .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.t.sieg { font-weight: 700; }
	.sc { font-family: var(--display); font-weight: 600; font-size: 25px; line-height: 1; min-width: 28px; text-align: right; color: var(--grau); }
	.t.sieg .sc { font-weight: 800; color: var(--fg); }
	.stern { border: 0; background: transparent; padding: 0; width: 44px; min-height: 40px; flex: none; color: var(--grau); justify-content: center; }
	.stern.an { color: #f2b33d; }
	.hinweis { background: var(--warn-bg); color: var(--warn); border-radius: 10px; padding: 10px 12px; font-weight: 600; font-size: 14px; }
	.installieren { padding-bottom: 12px; flex-direction: row; align-items: center; gap: 10px; font-size: 13px; }
	.installieren span { flex: 1; }
	.installieren small :global(svg) { display: inline-block; vertical-align: -3px; }
	.leer { display: flex; flex-direction: column; gap: 10px; align-items: center; text-align: center; padding: 32px 12px; color: var(--grau); }
	.leer b { color: var(--fg); font-size: 17px; }
	.chips { display: flex; gap: 6px; overflow-x: auto; margin-inline: -16px; padding: 2px 16px 4px; scrollbar-width: none; }
	.chips::-webkit-scrollbar { display: none; }
	.chips button { white-space: nowrap; border-radius: 999px; min-height: 40px; padding-inline: 16px; background: var(--karte); }
	.chips button.an { background: var(--en); color: var(--on-en); border-color: var(--en); }
	.gruppe { background: var(--karte); border: 1px solid var(--line); border-radius: 12px; padding: 6px 14px; }
	.gruppe[open] { padding-bottom: 14px; }
	.gruppe summary { cursor: pointer; list-style: none; display: flex; align-items: center; gap: 10px; min-height: 44px; }
	.gruppe summary::-webkit-details-marker { display: none; }
	.gname { flex: 1; font-family: var(--display); font-weight: 600; font-size: 20px; }
	.gruppe summary > :global(svg) { color: var(--grau); transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
	.gruppe[open] summary > :global(svg) { transform: rotate(90deg); }
	@media (prefers-reduced-motion: reduce) { .gruppe summary > :global(svg) { transition: none; } }
	.gruppe th, .gruppe td { padding-inline: 6px; }
	.gruppe table { margin-top: 4px; font-size: 14px; }
	.ergebnisse { margin-top: 12px; display: flex; flex-direction: column; font-size: 14px; }
	.erg:last-child { border-bottom: 0; }
	.erg { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--line); align-items: center; }
	.erg .nr { color: var(--grau); }
	.erg .paar { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.erg .paar.umbruch { white-space: normal; }
	.erg .stand { font-family: var(--mono); text-align: right; }
	.erg.fav .paar { font-weight: 700; color: var(--en); }
	.erg.weg { color: var(--grau); text-decoration: line-through; }
	tr.fav td { font-weight: 700; color: var(--en); }
	.runde { display: flex; justify-content: space-between; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--karte); font-weight: 500; color: var(--fg); text-decoration: none; }
	.runde.aktuell { border-color: var(--en); background: var(--en-h); font-weight: 600; }
	.team { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding: 3px 4px 3px 14px; min-height: 48px; }
	.teams { background: var(--karte); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
	.team:last-child { border-bottom: 0; }
	.team.an { background: var(--en-h); font-weight: 600; }
	.erinnerung { gap: 6px; padding-bottom: 12px; }
	.erinnerung .zeile { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.erinnerung .zeile span { flex: 1; display: flex; flex-direction: column; }
	.erinnerung .zeile > :global(svg) { color: var(--en); }
	.erinnerung small { color: var(--grau); font-size: 12px; }
	.erinnerung small.ok { color: var(--ok); }
	.erinnerung small.fehler { color: var(--bad); }
	.erinnerung button { min-height: 40px; white-space: nowrap; }
	.fuss { text-align: center; color: var(--grau); font-size: 13px; }
	.leiste { position: fixed; bottom: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 560px; display: grid; grid-template-columns: repeat(5, 1fr); background: var(--karte); border-top: 1px solid var(--line); /* iPhone: knapp über dem Wischbalken (Home-Indikator) – nicht den ganzen Sicherheitsbereich */ padding-bottom: max(4px, calc(env(safe-area-inset-bottom) - 18px)); z-index: 3; }
	.leiste button { border: 0; border-radius: 0; background: transparent; flex-direction: column; gap: 2px; padding: 6px 0 5px; font-size: 11px; color: var(--grau); justify-content: center; min-height: 56px; }
	.leiste .ic { display: grid; place-items: center; width: 52px; height: 28px; border-radius: 999px; transition: background-color 0.15s; }
	.leiste button.an .ic { background: var(--en-h); }
	.leiste button.an { color: var(--en); }
	.kot { display: block; color: var(--grau); font-size: 11.5px; }
	.sc small { font-size: 0.6em; }
</style>
