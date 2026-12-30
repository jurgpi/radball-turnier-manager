<script lang="ts">
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import { rundenTitel } from '#lib/runde.ts';
	import Plakate from '#lib/Plakate.svelte';
	import RundenKopf from '#lib/RundenKopf.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type G = PageProps['data']['gruppen'][number];
	type Sp = G['spiele'][number];

	const r = $derived(data.runde);
	const a = $derived(data.auswahl);
	const mehrFelder = $derived(r.felder > 1);
	const gewaehlt = $derived(a.gruppe === 'alle' ? data.gruppen : data.gruppen.filter((g) => String(g.id) === a.gruppe));
	const datum = (d: string) => {
		const t = new Date(`${d}T12:00:00`);
		return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
	};
	const kopfzeile = $derived(r.art === 'gruempel' ? r.bewerb : `${r.bewerb} · ${r.nr}. Runde`);
	const grundzeile = $derived(`${r.ort} · ${datum(r.datum)} · Beginn ${r.beginn} Uhr`);

	const ergebnis = (s: Sp) => (s.gestrichen ? 'gestrichen' : `${s.ergebnis}${s.nichtAngetreten ? ' w.o.' : ''}`);
	const spielzeit = (g: G) => (g.halbzeiten === 1 ? `${g.halbzeit} min` : `2 × ${g.halbzeit} min`);
	const nachNr = (g: G) => [...g.spiele].sort((x, y) => x.nr - y.nr);

	// Aushang: Zeilen je Anfangszeit, Spalten je Feld, feste Pausen dazwischen
	const aushang = $derived.by(() => {
		const spiele = gewaehlt
			.flatMap((g) => g.spiele.filter((s) => !s.gestrichen).map((s) => ({ ...s, ko: g.ko, gruppe: g.name, farbe: g.farbe })))
			.sort((x, y) => x.start - y.start || x.feld - y.feld);
		const zeiten = [...new Set(spiele.map((s) => s.start))].sort((x, y) => x - y);
		const pausen = r.pausen.map((p) => ({ ...p, min: Number(p.beginn.slice(0, 2)) * 60 + Number(p.beginn.slice(3, 5)) }));
		const zeilen: ({ art: 'pause'; beginn: string; name: string; dauer: number } | { art: 'zeit'; start: number; felder: (typeof spiele)[number][] })[] = [];
		let zuletzt = -1;
		for (const z of zeiten) {
			for (const p of pausen) if (p.min > zuletzt && p.min <= z) zeilen.push({ art: 'pause', beginn: p.beginn, name: p.name, dauer: p.dauer });
			zuletzt = z;
			zeilen.push({ art: 'zeit', start: z, felder: Array.from({ length: Math.max(1, r.felder) }, (_, f) => spiele.find((s) => s.start === z && s.feld === f + 1)!) });
		}
		return zeilen;
	});

	// Mannschaftsplan: je Mannschaft ihre Spiele, zwei Karten pro A4-Seite
	const karten = $derived(
		gewaehlt.flatMap((g) =>
			g.mannschaften.map((m) => ({
				gruppe: g,
				m,
				spiele: g.spiele
					.filter((s) => s.heimId === m.id || s.gastId === m.id)
					.sort((x, y) => x.start - y.start)
					.map((s) => {
						const heim = s.heimId === m.id;
						const eigene = heim ? s.toreHeim : s.toreGast;
						const gegner = heim ? s.toreGast : s.toreHeim;
						return { ...s, gegnerName: heim ? s.gast : s.heim, res: s.gestrichen ? 'gestrichen' : s.beendet ? `${eigene} : ${gegner}${s.nichtAngetreten ? ' w.o.' : ''}` : null };
					})
			}))
		)
	);
	const kartenSeiten = $derived(Array.from({ length: Math.ceil(karten.length / 2) }, (_, i) => karten.slice(i * 2, i * 2 + 2)));

	const plakat = $derived(a.vorlage === 'plakat' || a.vorlage === 'gruppen');
	const seiten = $derived(
		a.vorlage === 'plakat' ? Math.max(1, Math.ceil(data.gruppen.flatMap((g) => g.spiele.filter((s) => !s.gestrichen)).length / 80)) :
		a.vorlage === 'bogen' || a.vorlage === 'erg' ? gewaehlt.length : a.vorlage === 'team' ? kartenSeiten.length : 1
	);
	const absenden = (e: Event) => (e.currentTarget as HTMLElement).closest('form')?.requestSubmit();
</script>

<svelte:head><title>Druck · {rundenTitel(r, ' ')}</title>{@html `<style>@page { size: A4 ${plakat ? 'landscape; margin: 0' : 'portrait; margin: 12mm'}; }</style>`}</svelte:head>

{#snippet kopf(titel: string, unter: string)}
	<header class="sh-head">
		<div>
			<div class="sh-kick">{kopfzeile}</div>
			<h2>{titel}</h2>
			<div class="sh-sub">{unter}</div>
		</div>
		<div class="sh-qr">{@html data.qrKlein}<span>Live-Ergebnisse</span></div>
	</header>
{/snippet}
{#snippet fuss()}
	<footer class="sh-foot"><span>Radball Turniermanager</span><span>Stand {data.stand} Uhr</span></footer>
{/snippet}
{#snippet kaestchen()}<span class="sh-box"></span>{/snippet}

<div class="page">
	<div class="druck-ctl"><RundenKopf runde={r} seite="druck" /></div>
	<div class="druck-ctl panel">
		<div class="bar">
			<h2>Bögen drucken</h2>
			<span class="sp"></span>
			<button class="p" onclick={() => window.print()}>Drucken / als PDF speichern</button>
		</div>
		<form method="GET" class="bar auswahl" data-sveltekit-keepfocus data-sveltekit-noscroll>
			<label class="f">Vorlage
				<select name="v" onchange={absenden}>
					{#each Object.entries(data.vorlagen) as [k, l] (k)}<option value={k} selected={a.vorlage === k}>{l}</option>{/each}
				</select>
			</label>
			{#if a.vorlage !== 'qr' && !plakat}
				<label class="f">Gruppe
					<select name="g" onchange={absenden}>
						<option value="alle" selected={a.gruppe === 'alle'}>Alle Gruppen</option>
						{#each data.gruppen as g (g.id)}<option value={String(g.id)} selected={a.gruppe === String(g.id)}>{g.name}</option>{/each}
					</select>
				</label>
			{/if}
			{#if a.vorlage === 'bogen' || a.vorlage === 'aushang' || a.vorlage === 'plakat'}
				<label class="chk"><input type="checkbox" name="f" value="1" checked={a.gefuellt} onchange={absenden} /> Bereits gespielte Ergebnisse eintragen</label>
			{/if}
			{#if a.vorlage === 'erg' && r.art !== 'gruempel'}
				<label class="chk"><input type="checkbox" name="z" value="1" checked={a.zwischenstand} onchange={absenden} /> Gesamtwertung über die Runden dazu</label>
			{/if}
			<noscript><button>Anzeigen</button></noscript>
			<span class="pill n">{seiten} {seiten === 1 ? 'Seite' : 'Seiten'} A4{plakat ? ' quer' : ''}</span>
		</form>
		<p class="note">Gedruckt werden nur die Bögen, ohne Menüs. Im Druckdialog „Als PDF speichern“ wählen, um eine Datei zu erhalten. Der QR-Code öffnet die Fan-App dieser Runde.{#if plakat} Für die farbigen Flächen im Druckdialog „Hintergrundgrafiken“ einschalten und Ränder auf „Keine“ stellen.{/if}</p>
	</div>

	<div class="sheets" class:quer={plakat}>
		{#if plakat}
			{#key a.vorlage}<Plakate art={a.vorlage === 'plakat' ? 'plakat' : 'gruppen'} runde={r} gruppen={data.gruppen} gefuellt={a.gefuellt} qr={data.qrKlein} />{/key}
		{:else if a.vorlage === 'bogen'}
			{#each gewaehlt as g (g.id)}
				{@const spiele = nachNr(g)}
				<section class="sheet">
					{@render kopf(`Spielbogen ${g.name}`, `${r.ort} · ${datum(r.datum)} · Spielzeit ${spielzeit(g)}${g.halbzeiten === 1 ? (g.ko ? ` · bei Gleichstand ${g.goldenGoal ? `Golden Goal (${g.goldenGoal} min), dann ` : ''}4-Meter-Schießen` : '') : ` · Halbzeitpause ${g.pause} min`}`)}
					<table>
						<thead><tr><th>Nr.</th><th>Zeit</th>{#if mehrFelder}<th>Feld</th>{/if}<th>Mannschaft</th><th>Mannschaft</th>{#if g.halbzeiten !== 1}<th class="c">Halbzeit</th>{/if}<th class="c">Ende</th>{#if g.ko}<th class="c">4 m</th>{/if}<th class="c">Kürzel</th></tr></thead>
						<tbody>
							{#each spiele as s (s.id)}
								<tr class:gestrichen={s.gestrichen}>
									<td>{g.ko ? s.titel : s.nr}</td><td>{uhrzeit(s.start)}</td>{#if mehrFelder}<td>{s.feld}</td>{/if}<td>{s.heim}</td><td>{s.gast}</td>
									{#if g.halbzeiten !== 1}<td class="c">{@render kaestchen()} : {@render kaestchen()}</td>{/if}
									<td class="c">{#if a.gefuellt && (s.beendet || s.gestrichen)}<b>{ergebnis(s)}</b>{:else}{@render kaestchen()} : {@render kaestchen()}{/if}</td>
									{#if g.ko}<td class="c">{@render kaestchen()} : {@render kaestchen()}</td>{/if}
									<td class="c">{@render kaestchen()}</td>
								</tr>
							{/each}
						</tbody>
					</table>
					{#if !g.ko}<table class="sh-x">
						<thead><tr><th>Mannschaft</th>{#each spiele as s (s.id)}<th>{s.nr}</th>{/each}<th>Tore</th><th>Diff.</th><th>Pkt.</th><th>Rang</th></tr></thead>
						<tbody>
							{#each g.mannschaften as m (m.id)}
								<tr><td>{m.name}</td>{#each spiele as s (s.id)}<td class:off={s.heimId !== m.id && s.gastId !== m.id}></td>{/each}<td></td><td></td><td></td><td></td></tr>
							{/each}
						</tbody>
					</table>{/if}
					<div><b>Vorkommnisse</b><div class="sh-lines"></div></div>
					<div class="sign3"><div>Zeitnehmer</div><div>Schiedsrichter</div><div>Kommissär</div></div>
					{@render fuss()}
				</section>
			{/each}
		{:else if a.vorlage === 'aushang'}
			<section class="sheet">
				{@render kopf('Spielplan', `${r.ort} · ${datum(r.datum)} · ${a.gruppe === 'alle' ? 'alle Gruppen' : gewaehlt.map((g) => g.name).join(', ')}`)}
				{#if r.art === 'gruempel'}
					{@const zl = aushang.filter((z) => z.art === 'zeit').flatMap((z) => z.felder.filter(Boolean))}
					{@const halb = Math.ceil(zl.length / 2)}
					<div class="zweisp">
						{#each [zl.slice(0, halb), zl.slice(halb)] as teil, i (i)}
							<table class="eng"><tbody>
								{#each teil as s (s.id)}
									<tr class:koz={s.ko}><td class="t">{uhrzeit(s.start)}</td>{#if mehrFelder}<td>F{s.feld}</td>{/if}<td>{#if s.ko}<small>{s.gruppe} · {s.titel}</small>{:else}<small>{s.gruppe}</small>{/if}<b>{s.heimKurz} – {s.gastKurz}</b></td><td class="c">{#if a.gefuellt && s.beendet}<b>{ergebnis(s)}</b>{:else}<span class="feldchen">:</span>{/if}</td></tr>
								{/each}
							</tbody></table>
						{/each}
					</div>
				{:else}
				<table class="ag">
					<thead><tr><th>Zeit</th>{#each Array.from({ length: Math.max(1, r.felder) }, (_, i) => i + 1) as f (f)}<th>{mehrFelder ? `Feld ${f}` : 'Begegnung'}</th>{/each}</tr></thead>
					<tbody>
						{#each aushang as z, i (i)}
							{#if z.art === 'pause'}
								<tr class="brk"><td class="t">{z.beginn}</td><td colspan={Math.max(1, r.felder)}>{z.name} · {z.dauer} Minuten</td></tr>
							{:else}
								<tr>
									<td class="t">{uhrzeit(z.start)}</td>
									{#each z.felder as s, f (f)}
										<td>
											{#if s}
												<div class="ac">
													<b>{s.heimKurz} – {s.gastKurz}</b>
													<small><span class="gtag g{s.farbe}">{s.gruppe}</span>Spiel {s.nr}{#if a.gefuellt && s.beendet} · <b>{ergebnis(s)}</b>{/if}</small>
												</div>
											{/if}
										</td>
									{/each}
								</tr>
							{/if}
						{:else}
							<tr><td colspan="4">Keine Spiele.</td></tr>
						{/each}
					</tbody>
				</table>
				{/if}
				<p class="tc-note">Zeiten laut Plan. Verschiebungen am Turniertag und Live-Ergebnisse: QR-Code scannen.</p>
				{@render fuss()}
			</section>
		{:else if a.vorlage === 'team'}
			{#each kartenSeiten as paar, i (i)}
				<section class="sheet tc-page">
					{#each paar as k (k.m.id + '-' + k.gruppe.id)}
						<div class="tcard">
							<header class="sh-head">
								<div>
									<div class="sh-kick">{kopfzeile} · {r.ort}</div>
									<h2>{k.m.name}</h2>
									<div class="sh-sub">{k.gruppe.name} · {datum(r.datum)} · Spielzeit {spielzeit(k.gruppe)}</div>
								</div>
								<div class="sh-qr">{@html data.qrKlein}<span>Live</span></div>
							</header>
							<table>
								<thead><tr><th>Zeit</th>{#if mehrFelder}<th>Feld</th>{/if}<th>Gegner</th><th class="c">Ergebnis</th></tr></thead>
								<tbody>
									{#each k.spiele as s (s.id)}
										<tr class:gestrichen={s.gestrichen}><td>{uhrzeit(s.start)}</td>{#if mehrFelder}<td>{s.feld}</td>{/if}<td>{s.gegnerName}</td><td class="c">{#if s.res}<b>{s.res}</b>{:else}{@render kaestchen()} : {@render kaestchen()}{/if}</td></tr>
									{/each}
								</tbody>
							</table>
							<p class="tc-note">Bitte 10 Minuten vor Spielbeginn bereit sein. Aktuelle Zeiten und Verschiebungen: QR-Code scannen.</p>
						</div>
					{/each}
				</section>
			{:else}
				<p class="sub">Keine Mannschaften in der Auswahl.</p>
			{/each}
		{:else if a.vorlage === 'erg'}
			{#each gewaehlt as g (g.id)}
				{@const spiele = nachNr(g)}
				{@const fertig = spiele.filter((s) => s.beendet || s.gestrichen).length}
				<section class="sheet">
					{@render kopf(`Ergebnisse ${g.name}`, `${r.ort} · ${datum(r.datum)} · ${fertig === spiele.length && spiele.length ? 'Endstand' : `vorläufig, ${fertig} von ${spiele.length} Spielen`}`)}
					{#if !g.ko}<h3 class="sh-h3">{r.art === 'gruempel' ? 'Tabelle' : `Tabelle ${r.nr}. Runde`}</h3>
					<table>
						<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="c">Sp</th><th class="c">S</th><th class="c">U</th><th class="c">N</th><th class="c">Tore</th><th class="c">Diff.</th><th class="c">Pkt.</th></tr></thead>
						<tbody>
							{#each g.tabelle as z, i (z.mannschaft)}
								<tr>
									<td>{z.disqualifiziert ? '–' : `${i + 1}.`}</td><td>{z.name}{#if z.disqualifiziert} (disqualifiziert){/if}</td>
									<td class="c">{z.spiele}</td><td class="c">{z.siege}</td><td class="c">{z.unentschieden}</td><td class="c">{z.niederlagen}</td>
									<td class="c">{z.tore} : {z.gegentore}</td><td class="c">{z.differenz > 0 ? '+' : ''}{z.differenz}</td><td class="c"><b>{z.punkte}</b></td>
								</tr>
							{/each}
						</tbody>
					</table>{/if}
					{#if a.zwischenstand}
						{#if g.gesamt}
							<h3 class="sh-h3">Gesamtwertung nach der {r.nr}. Runde (Runden {g.gesamt.abRunde}–{r.nr})</h3>
							<table>
								<thead><tr><th>Rg.</th><th>Mannschaft</th><th class="c">Sp</th><th class="c">S</th><th class="c">U</th><th class="c">N</th><th class="c">Tore</th><th class="c">Diff.</th><th class="c">Pkt.</th></tr></thead>
								<tbody>
									{#each g.gesamt.zeilen as z, i (z.mannschaft)}
										<tr>
											<td>{z.disqualifiziert ? '–' : `${i + 1}.`}</td><td>{z.name}</td>
											<td class="c">{z.spiele}</td><td class="c">{z.siege}</td><td class="c">{z.unentschieden}</td><td class="c">{z.niederlagen}</td>
											<td class="c">{z.tore} : {z.gegentore}</td><td class="c">{z.differenz > 0 ? '+' : ''}{z.differenz}</td><td class="c"><b>{z.punkte}</b></td>
										</tr>
									{/each}
								</tbody>
							</table>
						{:else}
							<p class="sh-sub">{g.gesamtNeu ? 'Gruppe in dieser Runde neu zusammengesetzt – die Gesamtwertung beginnt mit dieser Runde (= Tabelle oben).' : 'Erste Runde dieser Gruppe – die Gesamtwertung entspricht der Tabelle oben.'}</p>
						{/if}
					{/if}
					<h3 class="sh-h3">Alle Spiele</h3>
					<table>
						<thead><tr><th>Nr.</th><th>Mannschaft</th><th>Mannschaft</th><th class="c">Ergebnis</th></tr></thead>
						<tbody>
							{#each spiele as s (s.id)}
								<tr class:gestrichen={s.gestrichen}><td>{g.ko ? s.titel : s.nr}</td><td>{s.heim}</td><td>{s.gast}</td><td class="c"><b>{s.beendet || s.gestrichen ? ergebnis(s) : '–'}</b></td></tr>
							{/each}
						</tbody>
					</table>
					{@render fuss()}
				</section>
			{/each}
		{:else}
			<section class="sheet qrs">
				{@render kopf('Live-Ergebnisse aufs Handy', grundzeile)}
				<div class="qrbig">{@html data.qrGross}</div>
				<ol class="qrsteps"><li>QR-Code mit der Handykamera scannen</li><li>Eigene Mannschaft mit dem Stern als Favorit markieren</li><li>Eigene Spiele, Verspätungen und Ergebnisse live sehen</li></ol>
				<div class="qrurl">{data.liveUrl}</div>
				{@render fuss()}
			</section>
		{/if}
	</div>
</div>

<style>
	.druck-ctl .auswahl { align-items: end; }
	.chk { display: inline-flex; gap: 6px; align-items: center; font-size: 14px; padding-bottom: 8px; }
	.sp { flex: 1; }

	/* Druckbögen: Papier bleibt in beiden Themes weiß, Farben sind bewusst fest */
	.sheets { display: flex; flex-direction: column; gap: 24px; align-items: center; }
	.sheets.quer { align-items: safe center; overflow-x: auto; padding-bottom: 12px; }
	.sheet { background: #fff; color: #14213d; width: 100%; max-width: 794px; padding: 36px 40px; border-radius: 4px; box-shadow: 0 1px 3px rgb(12 30 68 / 0.18), 0 8px 24px rgb(12 30 68 / 0.08); font-size: 12.5px; line-height: 1.4; display: flex; flex-direction: column; gap: 16px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
	.sheet h2 { font-family: var(--display); font-weight: 800; font-size: 28px; color: #0c1e44; margin: 2px 0; }
	.sh-head { display: flex; justify-content: space-between; gap: 16px; border-bottom: 3px solid #1f4d9a; padding-bottom: 12px; }
	.sh-kick { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #1f4d9a; font-weight: 600; }
	.sh-sub { color: #5a6478; font-size: 12.5px; }
	.sh-qr { width: 78px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 10px; color: #5a6478; }
	.sh-qr :global(svg), .qrbig :global(svg) { width: 100%; height: auto; display: block; }
	.sheet table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
	.sheet th { font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; color: #5a6478; font-weight: 600; border-bottom: 1.5px solid #14213d; padding: 6px; text-align: left; white-space: nowrap; }
	.sheet td { border-bottom: 1px solid #dde3ee; padding: 7px 6px; color: #14213d; white-space: normal; }
	.sheet .c { text-align: center; white-space: nowrap; }
	.sheet tr.gestrichen td { color: #8a94a8; text-decoration: line-through; }
	.sh-box { display: inline-block; width: 26px; height: 20px; border: 1px solid #8a94a8; border-radius: 3px; vertical-align: middle; }
	.sh-x th, .sh-x td { border: 1px solid #c5cddb; text-align: center; }
	.sh-x th:first-child, .sh-x td:first-child { text-align: left; }
	.sh-x td.off { background: #e3e8f1; }
	.sh-x td { height: 30px; }
	.sh-lines { height: 70px; background: repeating-linear-gradient(transparent 0 22px, #dde3ee 22px 23px); margin-top: 4px; }
	.sign3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 18px; }
	.sign3 div { border-top: 1px solid #14213d; padding-top: 4px; font-size: 11px; color: #5a6478; }
	.sh-foot { margin-top: auto; display: flex; justify-content: space-between; font-size: 10px; color: #8a94a8; border-top: 1px solid #dde3ee; padding-top: 6px; }
	.sh-h3 { font-family: var(--display); font-size: 17px; font-weight: 600; color: #0c1e44; margin: 4px 0 -6px; }
	.ag td { vertical-align: top; }
	.ag .t { font-family: var(--mono); font-weight: 700; white-space: nowrap; }
	.ag tr.brk td { background: #f3f6fb; font-style: italic; color: #5a6478; }
	.zweisp { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 22px; align-items: start; }
	.sheet .eng { font-size: 11px; line-height: 1.2; }
	.sheet .eng td { padding: 1px 4px; vertical-align: middle; }
	.eng .t { font-family: var(--mono); font-weight: 700; }
	.eng small { display: block; font-size: 9px; color: #5a6478; }
	.eng .koz td { background: #e3ecfa; }
	.feldchen { display: inline-block; width: 44px; height: 17px; border: 1px solid #8a94a8; border-radius: 3px; text-align: center; background: #fff; }
	.ac { display: flex; flex-direction: column; gap: 1px; }
	.ac b { font-size: 13px; }
	.ac small { color: #5a6478; font-size: 11px; }
	.gtag { display: inline-block; font-size: 10px; font-weight: 700; border-radius: 3px; padding: 0 4px; margin-right: 5px; }
	.gtag.g0 { background: #e3ecfa; color: #1f4d9a; }
	.gtag.g1 { background: #e3f3e9; color: #2e7d4f; }
	.gtag.g2 { background: #fcf1d8; color: #8a5a00; }
	.gtag.g3 { background: #f6e6f1; color: #8e2c6c; }
	.gtag.g4 { background: #e2f4f6; color: #12636e; }
	.gtag.g5 { background: #efe9f9; color: #5b3a9a; }
	.tc-page { padding: 0; gap: 0; }
	.tcard { padding: 28px 40px; display: flex; flex-direction: column; gap: 12px; min-height: 540px; }
	.tcard + .tcard { border-top: 1.5px dashed #8a94a8; }
	.tc-note { font-size: 11.5px; color: #5a6478; margin: auto 0 0; }
	.qrs { align-items: stretch; }
	.qrbig { width: min(100%, 320px); margin: 24px auto 8px; }
	.qrsteps { font-size: 16px; line-height: 1.8; max-width: 420px; margin: 0 auto; padding-left: 22px; }
	.qrurl { text-align: center; font-family: var(--mono); font-size: 13px; color: #1f4d9a; overflow-wrap: anywhere; }
	@media (max-width: 600px) {
		.sheet { padding: 20px 16px; }
		.tcard { padding: 20px 16px; }
		.sign3 { gap: 10px; }
		.sh-qr { width: 60px; }
	}

	@media print {
		:global(body) { background: #fff !important; }
		:global(.wrap > header), .druck-ctl { display: none !important; }
		:global(.wrap) { max-width: none !important; padding: 0 !important; }
		.page { padding: 0; gap: 0; }
		.sheets { display: block; }
		.sheets.quer { overflow: visible; padding: 0; }
		.sheet { box-shadow: none; border-radius: 0; max-width: none; padding: 0; break-after: page; page-break-after: always; }
		.sheet:last-child { break-after: auto; page-break-after: auto; }
		.tcard { min-height: 0; height: 136mm; padding: 0 0 8mm; }
		.tcard + .tcard { padding-top: 8mm; }
	}
</style>
