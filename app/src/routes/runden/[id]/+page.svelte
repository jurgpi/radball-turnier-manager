<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/Icon.svelte';
	import { MODI, vorlage, istModus } from '#lib/domain/ko.ts';
	import { uhrzeit } from '#lib/domain/zeitplan.ts';
	import RundenKopf from '#lib/RundenKopf.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.runde);
	const gruempel = $derived(r.bewerb.art === 'gruempel');
	const echte = $derived(r.gruppen.filter((g) => g.art !== 'ko'));
	type G = (typeof r.gruppen)[number];
	/** Passt der Finalmodus zu Gruppenzahl und Mannschaften? */
	const passt = (g: G) => istModus(g.modus) && !!vorlage(g.modus, echte.filter((x) => x.kategorie === g.kategorie).map((x) => x.mannschaften.length));
	const mehrFelder = $derived(r.felder > 1);
	const partner = (g: (typeof r.gruppen)[number]) => (g.zyklus ? r.gruppen.filter((x) => x.id !== g.id && x.zyklus === g.zyklus) : []);
	const absenden = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<div class="page">
	<RundenKopf runde={{ id: r.id, nr: r.nr, ort: r.ort, datum: r.datum, art: r.bewerb.art }} seite="planung" zurueck={{ href: `/bewerbe/${r.bewerbId}`, text: r.bewerb.name }} />
	{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="meldung" role="status">{form.ok}</p>{/if}

	<div class="tag">
	<form method="POST" action="?/einstellungen" use:enhance class="panel">
		<h3>Turniertag</h3>
		<div class="bar" style="align-items:end">
			<label class="f">Beginn<input name="beginn" type="time" value={r.beginn} required /></label>
			<label class="f">Spielfelder
				<select name="felder">{#each [1, 2, 3] as n}<option value={n} selected={r.felder === n}>{n}</option>{/each}</select>
			</label>
			{#if gruempel}<input type="hidden" name="pauseGruppenwechsel" value={r.pauseGruppenwechsel} />
			{:else}<label class="f">Pause beim Gruppenwechsel (min)<input name="pauseGruppenwechsel" type="number" min="0" max="60" value={r.pauseGruppenwechsel} /></label>{/if}
			<button>Speichern</button>
		</div>
	</form>

	<div class="panel">
		<h3>Feste Pausen</h3>
		{#each r.pausen as p (p.id)}
			<form method="POST" action="?/pauseLoeschen" use:enhance class="row">
				<span>{p.beginn} · {p.bezeichnung} · {p.dauer} min</span>
				<input type="hidden" name="id" value={p.id} />
				<button class="icon" aria-label="{p.bezeichnung} entfernen"><Icon name="zu" groesse={16} /></button>
			</form>
		{:else}<p class="sub">Keine festen Pausen.</p>{/each}
		<form method="POST" action="?/pause" use:enhance class="bar" style="align-items:end">
			<label class="f">Bezeichnung<input name="bezeichnung" placeholder="Mittagspause" /></label>
			<label class="f">Beginn<input name="beginn" type="time" required /></label>
			<label class="f">Dauer (min)<input name="dauer" type="number" min="5" max="180" value="30" /></label>
			<button>Hinzufügen</button>
		</form>
	</div>

	</div>

	<div class="bar gruppenkopf">
		<h2>Gruppen</h2><span class="sub">{gruempel ? 'Der Zeitplan mischt die Kategorien. Die Reihenfolge der Finalrunden bestimmt die Reihenfolge der Finali.' : 'Die Reihenfolge bestimmt den Zeitplan.'}</span><span class="sp"></span>
		<form method="POST" action="?/spielplan" use:enhance><button class="p">Spielplan neu erzeugen</button></form>
	</div>

	<div class="grid">
		{#each r.gruppen as g, i (g.id)}
			<div class="panel">
				<div class="bar">
					<h3>{g.name}</h3>
					{#if g.art === 'ko'}<span class="pill n">{g.spiele.length} Spiele</span>{:else}<span class="pill n">{g.mannschaften.length} Teams</span>{/if}
					{#if mehrFelder}<span class="pill n">Feld {g.spiele[0]?.feld ?? '–'}</span>{/if}
					{#if partner(g).length}<span class="pill l">im Wechsel mit {partner(g).map((x) => x.name).join(', ')}</span>{/if}
					<span class="sp"></span>
					<form method="POST" action="?/verschiebeGruppe" use:enhance class="bar">
						<input type="hidden" name="id" value={g.id} />
						<button class="icon" name="richtung" value="hoch" disabled={i === 0} aria-label="{g.name} nach vorne"><Icon name="hoch" groesse={16} /></button>
						<button class="icon" name="richtung" value="runter" disabled={i === r.gruppen.length - 1} aria-label="{g.name} nach hinten"><Icon name="runter" groesse={16} /></button>
					</form>
				</div>

				<p class="sub">{#if g.halbzeiten === 1}{g.halbzeit} min, danach {g.pauseNachSpiel} min Pause{g.fruehestens ? ` · ab ${g.fruehestens}` : ''}{' · '}{#if g.art === 'ko'}bei Gleichstand {g.goldenGoal ? `Golden Goal ${g.goldenGoal} min, dann ` : ''}4-Meter-Schießen{:else}{g.spiele.length} Spiele{/if}{:else}2 × {g.halbzeit} min, Halbzeitpause {g.halbzeitpause} min, nach dem Spiel {g.pauseNachSpiel} min · {g.spiele.length} Spiele{/if}</p>

				<details class="einstellungen">
				<summary><Icon name="weiter" groesse={15} />Spielzeiten und Ablauf</summary>
				<form method="POST" action="?/gruppeAendern" use:enhance class="bar" style="align-items:end">
					<input type="hidden" name="id" value={g.id} />
					{#if g.halbzeiten === 1}
						<label class="f">Spielzeit<input name="halbzeit" type="number" min="1" max="30" value={g.halbzeit} /></label>
						<label class="f">Beginn frühestens<input name="fruehestens" type="time" value={g.fruehestens ?? ''} /></label>
						{#if g.art === 'ko'}
							<label class="f">Golden Goal (min)<input name="goldenGoal" type="number" min="0" max="15" value={g.goldenGoal} /></label>
							<label class="f">Finalmodus<select name="modus">{#each Object.entries(MODI) as [k, l] (k)}<option value={k} selected={g.modus === k}>{l}</option>{/each}</select></label>
						{/if}
					{:else}
						<label class="f">Halbzeit<input name="halbzeit" type="number" min="3" max="15" value={g.halbzeit} /></label>
						<label class="f">Halbzeitpause<input name="halbzeitpause" type="number" min="0" max="15" value={g.halbzeitpause} /></label>
					{/if}
					<label class="f">Pause nach Spiel<input name="pauseNachSpiel" type="number" min="0" max="30" value={g.pauseNachSpiel} /></label>
					{#if mehrFelder}
						<label class="f">Spielfeld
							<select name="feld">
								<option value="auto" selected={g.feld === 'auto'}>Automatisch</option>
								{#each Array.from({ length: r.felder }, (_, k) => k + 1) as n}<option value={n} selected={g.feld === String(n)}>Feld {n}</option>{/each}
							</select>
						</label>
					{:else}<input type="hidden" name="feld" value={g.feld} />{/if}
					{#if !gruempel}<label class="f">Im Wechsel mit
						<select name="wechselMit">
							<option value="">– eigener Ablauf –</option>
							{#each r.gruppen.filter((x) => x.id !== g.id) as o (o.id)}<option value={o.id} selected={!!g.zyklus && o.zyklus === g.zyklus}>{o.name}</option>{/each}
						</select>
					</label>{/if}
					<button>Speichern</button>
				</form>
				<form method="POST" action="?/gruppeLoeschen" use:enhance={({ cancel }) => { if (!confirm(`Gruppe ${g.name} mit allen Spielen löschen? Das lässt sich nicht rückgängig machen.`)) cancel(); }}>
					<input type="hidden" name="id" value={g.id} />
					<button class="sm danger">Gruppe löschen</button>
				</form>
				</details>

				{#if g.art === 'ko'}
					{#if !passt(g)}<p class="sub">Noch keine Spiele: „{istModus(g.modus) ? MODI[g.modus] : 'kein Finalmodus'}“ passt noch nicht zu Gruppenzahl und Mannschaften dieser Kategorie. {g.modus === 'viertelfinale' ? 'Nötig sind 4 Gruppen oder 2 Gruppen mit je 4 Mannschaften.' : g.modus === 'halbfinale' ? 'Nötig sind 2 Gruppen oder 1 Gruppe mit 4 Mannschaften.' : 'Nötig sind 1 oder 2 Gruppen mit Mannschaften.'}</p>{/if}
					<div>{#each g.spiele as s (s.id)}<div class="row"><span><b>{s.titel}</b> · {s.heim.name} – {s.gast.name}</span><span>{uhrzeit(s.start)}</span></div>{/each}</div>
				{:else}
				<div>
					{#each g.mannschaften as gm (gm.mannschaftId)}
						<div class="row team">
							<b>{gm.mannschaft.name}</b>
							<span class="bar">
								<form method="POST" action="?/mannschaftVerschieben" use:enhance>
									<input type="hidden" name="mannschaftId" value={gm.mannschaftId} />
									<input type="hidden" name="von" value={g.id} />
									<select name="nach" aria-label="{gm.mannschaft.name} in andere Gruppe" onchange={absenden}>
										{#each echte as o (o.id)}<option value={o.id} selected={o.id === g.id}>{o.name}</option>{/each}
									</select>
								</form>
								<form method="POST" action="?/mannschaftEntfernen" use:enhance>
									<input type="hidden" name="mannschaftId" value={gm.mannschaftId} />
									<input type="hidden" name="gruppeId" value={g.id} />
									<button class="icon" aria-label="{gm.mannschaft.name} entfernen"><Icon name="zu" groesse={16} /></button>
								</form>
							</span>
						</div>
					{/each}
				</div>
				<form method="POST" action="?/mannschaft" use:enhance class="bar dazu">
					<input type="hidden" name="gruppeId" value={g.id} />
					<input name="name" placeholder="Mannschaft, z. B. Sulz 3" aria-label="Neue Mannschaft in {g.name}" required />
					<button>Hinzufügen</button>
				</form>
				{/if}
			</div>
		{/each}
	</div>

	{#if gruempel}
	<form method="POST" action="?/kategorie" use:enhance class="panel">
		<h3>Kategorie anlegen oder erweitern</h3>
		<div class="bar" style="align-items:end">
			<label class="f">Kategorie<input name="kategorie" required maxlength="20" placeholder="z. B. C" /></label>
			<label class="f">Gruppen<input name="gruppen" type="number" min="1" max="8" value="2" /></label>
			<label class="f">Finalmodus<select name="modus">{#each Object.entries(MODI) as [k, l] (k)}<option value={k}>{l}</option>{/each}<option value="">Keine Finalrunde</option></select></label>
			<label class="f">Beginn frühestens<input name="fruehestens" type="time" /></label>
			<label class="f">Spielzeit (min)<input name="halbzeit" type="number" min="1" max="30" value="5" /></label>
			<label class="f">Pause nach Spiel<input name="pauseNachSpiel" type="number" min="0" max="30" value="2" /></label>
			<label class="f">Golden Goal (min)<input name="goldenGoal" type="number" min="0" max="15" value="3" /></label>
			<button class="p">Übernehmen</button>
		</div>
		<p class="note">Viertelfinale: 4 Gruppen oder 2 Gruppen zu je 4 Mannschaften. Halbfinale: 2 Gruppen oder 1 Gruppe mit 4 Mannschaften. Platzierungsspiele: 1 oder 2 Gruppen. Golden Goal 0 = bei Gleichstand gleich 4-Meter-Schießen.</p>
	</form>
	{:else}
	<form method="POST" action="?/gruppe" use:enhance class="panel">
		<h3>Neue Gruppe</h3>
		<div class="bar" style="align-items:end">
			<label class="f">Name<input name="name" required placeholder="z. B. Schüler A" /></label>
			<label class="f">Halbzeit<input name="halbzeit" type="number" min="3" max="15" value="5" /></label>
			<label class="f">Halbzeitpause<input name="halbzeitpause" type="number" min="0" max="15" value="2" /></label>
			<label class="f">Pause nach Spiel<input name="pauseNachSpiel" type="number" min="0" max="30" value="2" /></label>
			<button class="p">Gruppe anlegen</button>
		</div>
	</form>
	{/if}
</div>

<style>
	.tag { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); align-items: stretch; }
	@media (max-width: 900px) { .tag { grid-template-columns: minmax(0, 1fr); } }
	.gruppenkopf { margin-top: 14px; }
	.gruppenkopf .sub { flex: 1 1 200px; }
	.team { padding: 4px 0; }
	.team b { font-weight: 500; }
	.team .bar { flex-wrap: nowrap; }
	/* Gruppenwechsel ist selten: Auswahl zurückhaltend, bis man darüberfährt */
	.team select { border-color: transparent; background: transparent; color: var(--grau); font-size: 13px; padding: 6px 4px; }
	.team select:hover, .team select:focus-visible { border-color: var(--line-2); background: var(--bg); color: var(--fg); }
	.dazu { margin-top: auto; flex-wrap: nowrap; }
	.dazu input[name='name'] { flex: 1; }
	.einstellungen summary { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; list-style: none; font-size: 13.5px; font-weight: 600; color: var(--en); min-height: 32px; }
	.einstellungen summary::-webkit-details-marker { display: none; }
	.einstellungen summary :global(svg) { transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
	.einstellungen[open] summary :global(svg) { transform: rotate(90deg); }
	.einstellungen form { margin-top: 8px; }
	@media (prefers-reduced-motion: reduce) { .einstellungen summary :global(svg) { transition: none; } }
</style>
