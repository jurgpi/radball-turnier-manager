<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.runde);
	const mehrFelder = $derived(r.felder > 1);
	const w = $derived(r.toreNichtantreten);

	// Rückfrage vor Änderungen, die eine Wertung umwerfen
	const fragen =
		(text: string): SubmitFunction =>
		({ cancel }) => {
			if (!confirm(text)) cancel();
			return async ({ update }) => update();
		};
	type S = PageProps['data']['spiele'][number];
	const paar = (s: S) => `${s.gruppe} Spiel ${s.nr} (${s.heim.name} – ${s.gast.name})`;
	const naName = (s: S) => (s.nichtAngetreten === 'heim' ? s.heim.name : s.gast.name);

	let dqGruppe = $state<number | null>(null);
</script>

<div class="page">
	<div class="bar"><a href="/runden/{r.id}" class="btn sm">← Planung</a></div>
	<div class="bar">
		<h1>Spielplan · {r.nr}. Runde {r.ort}</h1><span class="sp"></span>
		<a class="btn" href="/runden/{r.id}/tabellen">Tabellen</a>
		<a class="btn" href="/runden/{r.id}/zeitplan">Zeitplan</a>
		<a class="btn" href="/runden/{r.id}/druck">Druck</a>
		<a class="btn" href="/runden/{r.id}/gericht">Wettkampfgericht</a>
		<a class="btn" href="/runden/{r.id}/tafel" target="_blank" rel="noopener">Anzeigetafel ↗</a>
		<a class="btn" href="/runden/{r.id}/info" target="_blank" rel="noopener">Infoscreen ↗</a>
		<a class="btn" href="/runden/{r.id}/fan" target="_blank" rel="noopener">Fan-App ↗</a>
	</div>
	{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="pill l" role="status">{form.ok}</p>{/if}

	<div class="panel scroll">
		<table>
			<thead>
				<tr><th>Zeit</th>{#if mehrFelder}<th>Feld</th>{/if}<th>Gruppe</th><th>Nr.</th><th>Begegnung</th><th class="n">Ergebnis</th>{#if data.darfKorrigieren}<th></th>{/if}</tr>
			</thead>
			<tbody>
				{#each data.spiele as s (s.id)}
					<tr class:weg={s.gestrichen}>
						<td class="zeit">{uhrzeit(s.start)}</td>
						{#if mehrFelder}<td>{s.feld}</td>{/if}
						<td>{s.gruppe}</td>
						<td>{s.nr}</td>
						<td class="paar">{s.heim.name} – {s.gast.name}</td>
						<td class="n">
							{#if s.gestrichen}
								<span class="pill x">gestrichen{s.wertung === 'dq' ? ' (Disq.)' : ''}</span>
							{:else if s.status === 'beendet'}
								<b>{s.toreHeim} : {s.toreGast}</b>
								{#if s.nichtAngetreten}<br /><small class="hinweis">{naName(s)} nicht angetreten{s.wertung === 'dq' ? ' (Disq.)' : ''}</small>{/if}
							{:else if s.status === 'laeuft'}
								<span class="pill l">läuft</span>
							{:else if data.darfKorrigieren}
								<form method="POST" action="?/ergebnis" use:enhance class="erg">
									<input type="hidden" name="id" value={s.id} />
									<input name="toreHeim" type="number" min="0" max="50" required aria-label="Tore {s.heim.name}" />
									<span>:</span>
									<input name="toreGast" type="number" min="0" max="50" required aria-label="Tore {s.gast.name}" />
									<button class="sm">Speichern</button>
								</form>
							{:else}–{/if}
						</td>
						{#if data.darfKorrigieren}
							<td class="aktionen">
								{#if s.wertung === 'dq'}
									<small class="hinweis">über Disqualifikation</small>
								{:else if s.gestrichen}
									<form method="POST" action="?/wiederherstellen" use:enhance={fragen(`${paar(s)} wieder werten?`)}>
										<input type="hidden" name="id" value={s.id} /><button class="sm">Wieder werten</button>
									</form>
								{:else if s.nichtAngetreten}
									<form method="POST" action="?/nichtAngetreten" use:enhance={fragen(`Nichtantreten bei ${paar(s)} aufheben? Das Spiel ist danach wieder offen.`)}>
										<input type="hidden" name="id" value={s.id} /><input type="hidden" name="seite" value="aufheben" />
										<button class="sm">Aufheben</button>
									</form>
								{:else}
									<details class="menue">
										<summary class="btn sm">Korrektur</summary>
										<div class="menueliste">
											{#if s.status === 'beendet'}
												<form method="POST" action="?/zuruecksetzen" use:enhance={fragen(`Ergebnis von ${paar(s)} löschen und Spiel wieder öffnen? Das Spielprotokoll (Tore, Strafen) wird dabei gelöscht.`)}>
													<input type="hidden" name="id" value={s.id} /><button class="sm">Wieder öffnen</button>
												</form>
											{/if}
											{#if s.status === 'geplant'}
												{#each [['heim', s.heim.name, `0 : ${w}`], ['gast', s.gast.name, `${w} : 0`]] as [seite, wer, wertung] (seite)}
													<form method="POST" action="?/nichtAngetreten" use:enhance={fragen(`${wer} ist bei ${paar(s)} nicht angetreten? Wertung ${wertung}.`)}>
														<input type="hidden" name="id" value={s.id} /><input type="hidden" name="seite" value={seite} />
														<button class="sm">{wer} nicht angetreten</button>
													</form>
												{/each}
											{/if}
											<form method="POST" action="?/streichen" use:enhance={fragen(`${paar(s)} ${s.status === 'laeuft' ? 'abbrechen und ' : ''}streichen? Es zählt dann nicht für die Tabelle.`)}>
												<input type="hidden" name="id" value={s.id} /><button class="sm danger">{s.status === 'laeuft' ? 'Abbrechen und streichen' : 'Spiel streichen'}</button>
											</form>
										</div>
									</details>
								{/if}
							</td>
						{/if}
					</tr>
				{:else}
					<tr><td colspan="7">Noch keine Spiele. In der Planung Mannschaften eintragen und „Spielplan neu erzeugen“ wählen.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>

	{#if data.darfKorrigieren}
		<section class="panel">
			<h2>Disqualifikation</h2>
			<p class="sub">
				<b>Alle Spiele annullieren</b>: Spiele dieser Mannschaft zählen für niemanden, offene fallen aus dem Zeitplan.
				<b>Offene Spiele verloren</b>: Gespielte zählen weiter, offene werden {w} : 0 für die Gegner gewertet. Beides lässt sich aufheben.
			</p>
			{#each data.gruppen.filter((g) => g.mannschaften.some((m) => m.dq)) as g (g.id)}
				{#each g.mannschaften.filter((m) => m.dq) as m (m.id)}
					<div class="row">
						<span><b>{m.name}</b> ({g.name}) – {m.dq === 'annullieren' ? 'alle Spiele annulliert' : 'offene Spiele verloren'}{m.grund ? `: ${m.grund}` : ''}</span>
						<form method="POST" action="?/dqAufheben" use:enhance={fragen(`Disqualifikation von ${m.name} aufheben? Die dadurch geänderten Spiele werden wieder offen.`)}>
							<input type="hidden" name="gruppe" value={g.id} /><input type="hidden" name="mannschaft" value={m.id} />
							<button class="sm">Aufheben</button>
						</form>
					</div>
				{/each}
			{/each}
			<form
				method="POST"
				action="?/disqualifizieren"
				class="dq"
				use:enhance={({ formData, cancel }) => {
					const g = data.gruppen.find((x) => x.id === Number(formData.get('gruppe')));
					const m = g?.mannschaften.find((x) => x.id === Number(formData.get('mannschaft')));
					if (!m || !confirm(`${m.name} in ${g!.name} wirklich disqualifizieren?`)) return cancel();
					return async ({ update }) => update();
				}}
			>
				<label class="f">Gruppe
					<select name="gruppe" bind:value={dqGruppe} required>
						<option value={null} disabled>wählen …</option>
						{#each data.gruppen as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
					</select>
				</label>
				<label class="f">Mannschaft
					<select name="mannschaft" required disabled={dqGruppe === null}>
						{#each data.gruppen.find((g) => g.id === dqGruppe)?.mannschaften.filter((m) => !m.dq) ?? [] as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
					</select>
				</label>
				<label class="f">Wertung
					<select name="modus"><option value="annullieren">Alle Spiele annullieren</option><option value="wo">Offene Spiele verloren</option></select>
				</label>
				<label class="f grund">Grund <input name="grund" required placeholder="z. B. Regelverstoß, Spieler nicht spielberechtigt" /></label>
				<button class="danger">Disqualifizieren</button>
			</form>
		</section>
	{/if}
	<p class="note">Hier werden Ergebnisse nachgetragen oder korrigiert. Live mit Uhr, Toren und Strafen läuft über das Wettkampfgericht. Bei Nichtantreten gewinnt der Gegner {w} : 0 (Einstellung der Runde). Alle Korrekturen stehen im Protokoll.</p>
</div>

<style>
	.zeit { font-family: var(--mono); font-weight: 700; }
	.erg { display: inline-flex; gap: 4px; align-items: center; }
	.erg input { width: 52px; }
	tr.weg td { color: var(--grau); }
	tr.weg .paar { text-decoration: line-through; }
	.hinweis { color: var(--warn); font-size: 12px; white-space: normal; }
	.aktionen { text-align: right; }
	.menue { position: relative; display: inline-block; }
	.menue summary { list-style: none; cursor: pointer; }
	.menue summary::-webkit-details-marker { display: none; }
	.menueliste { position: absolute; right: 0; top: calc(100% + 4px); z-index: 5; background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 6px; display: flex; flex-direction: column; gap: 4px; min-width: 220px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.12); }
	.menueliste button { width: 100%; justify-content: flex-start; }
	.dq { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 2fr) auto; gap: 10px; align-items: end; }
	@media (max-width: 900px) { .dq { grid-template-columns: minmax(0, 1fr); } }
	.dq select, .dq input { width: 100%; }
</style>
