<script lang="ts">
	// Plakate fürs Grümpelturnier im Querformat (A4, randlos): Spielplan und Gruppen mit Spielmodus.
	import { istModus } from './domain/ko.ts';
	import { aufzaehlen, spielmodusText, zahlwort } from './domain/spielmodus.ts';
	import { uhrzeit } from './domain/zeitplan.ts';

	type Sp = { id: number; titel: string; ergebnis: string; feld: number; start: number; heim: string; gast: string; beendet: boolean; gestrichen: boolean; nichtAngetreten: string | null };
	type G = { id: number; name: string; ko: boolean; kategorie: string | null; modus: string | null; fruehestens: string | null; halbzeit: number; pauseNachSpiel: number; goldenGoal: number; mannschaften: { id: number; name: string }[]; spiele: Sp[] };
	let { art, runde, gruppen, gefuellt = false, qr }: {
		art: 'plakat' | 'gruppen';
		runde: { bewerb: string; ort: string; datum: string; beginn: string; felder: number; pausen: { beginn: string; dauer: number; name: string }[] };
		gruppen: G[];
		gefuellt?: boolean;
		qr: string;
	} = $props();

	const echte = $derived(gruppen.filter((g) => !g.ko));
	const kategorien = $derived([...new Set(echte.map((g) => g.kategorie ?? g.name))]);
	const chip = (g: G) => (g.ko ? (g.kategorie ?? g.name) : g.name);
	/** Farbe je Gruppe; Finalspiele nehmen die Farbe der letzten Gruppe ihrer Kategorie. */
	const farbe = (g: G) => {
		const i = g.ko ? echte.findLastIndex((x) => x.kategorie === g.kategorie) : echte.findIndex((x) => x.id === g.id);
		return Math.max(0, i) % 7;
	};
	const datum = $derived.by(() => {
		const t = new Date(`${runde.datum}T12:00:00`);
		return Number.isNaN(t.getTime()) ? runde.datum : t.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	});

	// Spielplan: durchnummeriert nach Anfangszeit, zwei Spalten, höchstens 80 Spiele je Blatt
	const spiele = $derived(
		gruppen
			.flatMap((g) => g.spiele.filter((s) => !s.gestrichen).map((s) => ({ ...s, ko: g.ko, chip: chip(g), farbe: farbe(g) })))
			.sort((a, b) => a.start - b.start || a.feld - b.feld)
			.map((s, i) => ({ ...s, lfd: i + 1 }))
	);
	const blaetter = $derived(
		Array.from({ length: Math.max(1, Math.ceil(spiele.length / 80)) }, (_, i) => {
			const teil = spiele.slice(i * 80, i * 80 + 80);
			const halb = Math.max(1, Math.ceil(teil.length / 2) + (teil.length > 20 ? 1 : 0)); // rechts bleibt Platz für die Erklärung
			return { spalten: [teil.slice(0, halb), teil.slice(halb)], hoehe: Math.min(26, 556 / halb) };
		})
	);
	const spaeter = $derived(
		kategorien
			.map((k) => ({ k, ab: echte.find((g) => (g.kategorie ?? g.name) === k)?.fruehestens }))
			.filter((x) => x.ab && x.ab > runde.beginn)
			.map((x) => `${x.k} ab ${x.ab}`)
			.join(' · ')
	);
	const eindeutig = (x: string[]) => aufzaehlen([...new Set(x)]);
	const dauer = $derived(`Spielzeit 1 × ${eindeutig(echte.map((g) => String(g.halbzeit)))} Minuten`);
	const takt = $derived(`im Zeitplan sind ${eindeutig(echte.map((g) => String(g.halbzeit + g.pauseNachSpiel)))} Minuten pro Spiel gerechnet`);
	const pausen = $derived(runde.pausen.map((p) => `${p.name} ${p.beginn} (${p.dauer} min)`).join(', '));

	// Gruppen-Plakat
	const links = $derived(echte.slice(0, Math.ceil(echte.length / 2)));
	const rechts = $derived(echte.slice(links.length));
	const linksText = $derived.by(() => {
		const k = [...new Set(links.map((g) => g.kategorie ?? g.name))];
		const n = links.reduce((s, g) => s + g.mannschaften.length, 0);
		return k.length === 1 && echte.filter((g) => (g.kategorie ?? g.name) === k[0]).length === links.length
			? `Kategorie ${k[0]} · ${n} Mannschaften${links.length > 1 ? ` in ${zahlwort(links.length)} Gruppen` : ''}`
			: `${echte.reduce((s, g) => s + g.mannschaften.length, 0)} Mannschaften in ${zahlwort(echte.length)} Gruppen`;
	});
	const regeln = $derived(
		kategorien.map((k) => {
			const m = gruppen.find((g) => g.ko && g.kategorie === k)?.modus;
			return {
				k,
				text: spielmodusText(
					echte.filter((g) => (g.kategorie ?? g.name) === k).map((g) => ({ name: g.name, mannschaften: g.mannschaften.length, spiele: g.spiele.filter((s) => !s.gestrichen).length })),
					istModus(m) ? m : null
				)
			};
		})
	);
	const finali = $derived(
		gruppen
			.filter((g) => g.ko)
			.flatMap((g) => g.spiele.filter((s) => s.titel === 'Finale' && !s.gestrichen).map((s) => ({ k: chip(g), start: s.start })))
			.sort((a, b) => a.start - b.start)
			.map((x) => x.k)
	);
	const gleichstand = $derived.by(() => {
		const ko = gruppen.filter((g) => g.ko && g.spiele.length);
		if (!ko.length) return '';
		const text = (n: number) => (n ? `${n} Minuten Golden Goal, dann 4-Meter-Schießen` : '4-Meter-Schießen');
		return ko.every((g) => g.goldenGoal === ko[0].goldenGoal)
			? `Bei Gleichstand in den Finalspielen: ${text(ko[0].goldenGoal)}.`
			: `Bei Gleichstand in den Finalspielen: ${ko.map((g) => `${chip(g)} ${text(g.goldenGoal)}`).join('; ')}.`;
	});

	/** „0 : 0 (1 : 2 n. 4 m)“ → „0:0 (1:2 4m)“, sonst zu breit für die Spalte */
	const kurz = (e: string) => (e.length > 9 ? e.replaceAll(' : ', ':').replace(' n. 4 m', ' 4m') : e);

	/** Schrift verkleinern, bis der Inhalt auf das Blatt passt (viele Gruppen, lange Texte). */
	function einpassen(el: HTMLElement) {
		const passe = () => {
			let groesse = 14;
			el.style.fontSize = `${groesse}px`;
			while (el.scrollHeight > el.clientHeight && groesse > 6) el.style.fontSize = `${(groesse -= 0.25)}px`;
		};
		passe();
		document.fonts?.ready.then(passe);
	}
</script>

{#snippet marke(name: string, f: number)}<span class="chip c{f}">{name}</span>{/snippet}
{#snippet code()}<div class="ecke"><div class="qr">{@html qr}<span>Live-Ergebnisse</span></div><img class="maskottchen" src="/gruempel-maskottchen.webp" alt="" /></div>{/snippet}
{#snippet karte(g: G)}
	<div class="karte">
		<div class="kopf">{@render marke(g.name, farbe(g))}<b>{g.name === g.kategorie ? 'Kategorie' : 'Gruppe'} {g.name}</b>{#if g.kategorie && g.name !== g.kategorie}<small>Kategorie {g.kategorie}</small>{/if}</div>
		<ul class:zwei={g.mannschaften.length > 5}>{#each g.mannschaften as m (m.id)}<li>{m.name}</li>{:else}<li class="leer">noch keine Mannschaften</li>{/each}</ul>
	</div>
{/snippet}

{#if art === 'plakat'}
	{#each blaetter as b, i (i)}
		<section class="plakat plan" style:--zeile="{b.hoehe}px">
			<header>
				<img src="/logo-rv-enzian-weiss.png" alt="RV Enzian Sulz" />
				<div class="titel"><h2>Spielplan{blaetter.length > 1 ? ` ${i + 1}/${blaetter.length}` : ''}</h2><p>{runde.bewerb} · {runde.ort}<br />{datum} · Beginn {runde.beginn} Uhr</p></div>
				{@render code()}
			</header>
			<div class="spalten">
				{#each b.spalten as teil, j (j)}
					<div class="feld">
						<div class="z th"><span>Nr.</span><span>Uhr</span><span>Kat.</span><span>Begegnung</span><span class="mitte">Ergebnis</span></div>
						{#each teil as s (s.id)}
							<div class="z" class:ko={s.ko}>
								<span class="nr">{s.lfd}</span><b class="uhr">{uhrzeit(s.start)}</b><span>{@render marke(s.chip, s.farbe)}</span>
								{#if s.ko}
									<span class="paar mitte" class:lang={(s.titel + s.heim + s.gast).length > 44}><b>{s.titel}: {s.heim} – {s.gast}</b></span>
								{:else}
									<span class="paar"><span class="h" class:lang={s.heim.length > 20} class:sehrlang={s.heim.length > 27}>{s.heim}</span><span>–</span><span class:lang={s.gast.length > 20} class:sehrlang={s.gast.length > 27}>{s.gast}</span></span>
								{/if}
								{#if gefuellt && s.beendet}<b class="mitte erg" class:lang={s.ergebnis.length > 9}>{kurz(s.ergebnis)}</b>{:else}<span class="kasten">{#if runde.felder > 1}<small>Feld {s.feld}</small>{/if}:</span>{/if}
							</div>
						{/each}
						{#if j === 0}
							<div class="legende">Kategorie {#each echte as g (g.id)}{@render marke(g.name, farbe(g))}{/each}<span>{spaeter}</span></div>
						{:else if spiele.some((s) => s.ko)}
							<div class="legende"><i></i>Blau hinterlegt = K.-o.-Spiele (Viertelfinale, Halbfinale, Platzierungsspiele)</div>
						{/if}
					</div>
				{/each}
			</div>
			<footer>{dauer}, {takt}.{pausen ? ` Pausen: ${pausen}.` : ''} Zeiten sind Richtzeiten, Änderungen vorbehalten.</footer>
		</section>
	{/each}
{:else}
	<section class="plakat gruppen">
		<div class="hell" use:einpassen>
			<h2>Die Gruppen</h2>
			<p class="unter">{linksText}</p>
			{#each links as g (g.id)}{@render karte(g)}{/each}
		</div>
		<div class="band"><svg viewBox="0 0 561 92" preserveAspectRatio="none" aria-hidden="true"><path d="M0 38 L561 0 V92 H0 Z" fill="#7fa1d6" /><path d="M0 58 L561 30 V92 H0 Z" fill="#123a7c" /></svg><b>{runde.bewerb}</b></div>
		<div class="blau" use:einpassen>
			<header><img src="/logo-rv-enzian-weiss.png" alt="RV Enzian Sulz" />{@render code()}</header>
			{#each rechts as g (g.id)}{@render karte(g)}{/each}
			<h3>So wird gespielt</h3>
			<dl>{#each regeln as x (x.k)}<dt>Kategorie {x.k}</dt><dd>{x.text}</dd>{/each}</dl>
			<p class="schluss">
				{#if finali.length > 1}Den Abschluss bilden die Finali: zuerst {finali.length === 2 ? `${finali[0]}, dann ${finali[1]}` : `${finali[0]}, dann ${finali.slice(1, -1).join(', ')}, zuletzt ${finali[finali.length - 1]}`}.{/if}
				{gleichstand}<br />{dauer}, {datum}, Beginn {runde.beginn} Uhr.
			</p>
		</div>
	</section>
{/if}

<style>
	/* A4 quer bei 96 dpi; am Bildschirm und im Druck dieselben Maße */
	.plakat { width: 1122px; height: 793px; flex: none; position: relative; overflow: hidden; box-sizing: border-box; color: #14213d; background: #123a7c linear-gradient(118deg, #1a4a97 0 27%, #123a7c 27% 100%) no-repeat; box-shadow: 0 1px 3px rgb(12 30 68 / 0.18), 0 8px 24px rgb(12 30 68 / 0.08); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
	.plakat :global(*) { box-sizing: border-box; }
	h2, h3, p, ul, dl, dd { margin: 0; padding: 0; }
	h2 { font-family: var(--display); font-weight: 800; }
	header { display: flex; align-items: center; gap: 28px; }
	header img { height: 84px; width: auto; }
	.ecke { margin-left: auto; display: flex; align-items: center; gap: 18px; }
	header .maskottchen { width: 98px; height: 98px; padding: 3px; object-fit: cover; border-radius: 50%; background: #fff; box-shadow: 5px 4px 0 -1px #1a4a97, 5px 4px 0 0 #7fa1d6; }
	.qr { display: flex; align-items: center; flex-direction: column; gap: 3px; font-size: 9.5px; font-weight: 600; color: #14213d; background: #fff; border-radius: 8px; padding: 7px 7px 4px; }
	.qr :global(svg) { width: 72px; height: 72px; display: block; }

	.chip { display: inline-block; min-width: 34px; padding: 0 7px; border-radius: 99px; text-align: center; font-size: 9.5px; font-weight: 700; line-height: 14px; }
	.karte .chip { box-shadow: 0 0 0 1.5px #fff; }
	.c0 { background: #d3dff3; color: #14213d; }
	.c1 { background: #a9c1e8; color: #14213d; }
	.c2 { background: #7fa1d6; color: #0c1e44; }
	.c3 { background: #2f63b5; color: #fff; }
	.c4 { background: #1a4a97; color: #fff; }
	.c5 { background: #2b3f63; color: #fff; }
	.c6 { background: #101b33; color: #fff; }

	.plan { padding: 24px 30px 14px; display: flex; flex-direction: column; gap: 14px; }
	.plan h2 { font-size: 38px; line-height: 1.05; color: #fff; }
	.plan .titel p { color: #c9d8f2; font-size: 14px; line-height: 1.35; margin-top: 3px; }
	.spalten { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px; min-height: 0; }
	.feld { background: #fff; border-radius: 12px; padding: 8px 12px; }
	.z { display: grid; grid-template-columns: 22px 38px 42px minmax(0, 1fr) 68px; gap: 6px; align-items: center; height: var(--zeile); padding: 0 6px; font-size: min(12px, calc(var(--zeile) * 0.62)); line-height: 1.4; }
	.z:nth-child(odd) { background: #eff3fa; }
	.z.ko { background: #c9d8f2; }
	.z.th { height: 22px; background: none; border-bottom: 1.5px solid #14213d; font-size: 9.5px; font-weight: 700; text-transform: uppercase; }
	.nr { text-align: right; color: #5a6478; }
	.uhr { font-variant-numeric: tabular-nums; }
	.mitte { text-align: center; }
	.paar:not(.mitte) { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 6px; align-items: center; }
	.paar, .paar > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.h { text-align: right; }
	.lang { font-size: 0.8em; letter-spacing: -0.02em; }
	.paar > .sehrlang { font-size: 0.68em; }
	.erg { white-space: nowrap; }
	.kasten { position: relative; height: calc(var(--zeile) - 4px); border: 1px solid #7d8bab; border-radius: 4px; background: #fff; display: grid; place-items: center; line-height: 1; }
	.kasten small { position: absolute; left: 3px; font-size: 7px; color: #5a6478; }
	.legende { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 7px 6px 0; font-size: 10px; color: #42506b; }
	.legende i { width: 34px; height: 13px; border-radius: 3px; background: #c9d8f2; }
	.plan footer { color: #c9d8f2; font-size: 10.5px; }

	.gruppen { display: grid; grid-template-columns: 1fr 1fr; background: #fff; }
	/* Größen in em: einpassen() verkleinert die Schrift, bis alles Platz hat */
	.hell, .blau { height: 793px; overflow: hidden; font-size: 14px; line-height: 1.35; }
	.hell { height: 701px; padding: 44px 40px 0 48px; }
	.hell h2 { font-size: 2.9em; line-height: 1.05; color: #123a7c; }
	.unter { font-size: 1.1em; margin: 4px 0 1.1em; color: #42506b; }
	.blau { padding: 28px 46px 20px 40px; color: #fff; background: #123a7c linear-gradient(218deg, #1a4a97 0 24%, #123a7c 24% 100%) no-repeat; }
	.blau header { margin-bottom: 1.1em; }
	.karte { border-radius: 10px; padding: 0.75em 1.1em 0.8em; margin-bottom: 0.9em; background: #dfe8f6; color: #14213d; }
	.blau .karte { background: #fff; }
	.kopf { display: flex; align-items: center; gap: 0.8em; margin-bottom: 0.4em; color: #123a7c; }
	.kopf b { font-size: 1.15em; }
	.kopf small { margin-left: auto; font-size: 0.8em; color: #5a6478; }
	.karte ul { list-style: none; }
	.karte .zwei { columns: 2; }
	.karte li { font-weight: 600; line-height: 1.45; break-inside: avoid; }
	.karte .leer { font-weight: 400; color: #5a6478; }
	.blau h3 { font-size: 1.25em; margin: 0.9em 0 0.4em; color: #fff; }
	.blau dl { display: grid; grid-template-columns: 7em minmax(0, 1fr); gap: 0.45em 1em; font-size: 0.86em; }
	.blau dt { color: #a9c1e8; font-weight: 600; }
	.schluss { margin-top: 0.8em; font-size: 0.86em; color: #c9d8f2; }
	.band { position: absolute; left: 0; bottom: 0; width: 561px; height: 92px; }
	.band svg { width: 100%; height: 100%; display: block; }
	.band b { position: absolute; left: 48px; right: 24px; bottom: 11px; color: #fff; font-size: 13px; text-transform: uppercase; letter-spacing: 0.03em; }

	@media print {
		.plakat { width: 297mm; height: 209.8mm; box-shadow: none; break-after: page; }
		.plakat:last-child { break-after: auto; }
	}
</style>
