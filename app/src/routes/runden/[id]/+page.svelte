<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/Icon.svelte';
	import RundenKopf from '#lib/RundenKopf.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.runde);
	const mehrFelder = $derived(r.felder > 1);
	const partner = (g: (typeof r.gruppen)[number]) => (g.zyklus ? r.gruppen.filter((x) => x.id !== g.id && x.zyklus === g.zyklus) : []);
	const absenden = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<div class="page">
	<RundenKopf runde={r} seite="planung" zurueck={{ href: `/bewerbe/${r.bewerbId}`, text: r.bewerb.name }} />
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
			<label class="f">Pause beim Gruppenwechsel (min)<input name="pauseGruppenwechsel" type="number" min="0" max="60" value={r.pauseGruppenwechsel} /></label>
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
		<h2>Gruppen</h2><span class="sub">Die Reihenfolge bestimmt den Zeitplan.</span><span class="sp"></span>
		<form method="POST" action="?/spielplan" use:enhance><button class="p">Spielplan neu erzeugen</button></form>
	</div>

	<div class="grid">
		{#each r.gruppen as g, i (g.id)}
			<div class="panel">
				<div class="bar">
					<h3>{g.name}</h3>
					<span class="pill n">{g.mannschaften.length} Teams</span>
					{#if mehrFelder}<span class="pill n">Feld {g.spiele[0]?.feld ?? '–'}</span>{/if}
					{#if partner(g).length}<span class="pill l">im Wechsel mit {partner(g).map((x) => x.name).join(', ')}</span>{/if}
					<span class="sp"></span>
					<form method="POST" action="?/verschiebeGruppe" use:enhance class="bar">
						<input type="hidden" name="id" value={g.id} />
						<button class="icon" name="richtung" value="hoch" disabled={i === 0} aria-label="{g.name} nach vorne"><Icon name="hoch" groesse={16} /></button>
						<button class="icon" name="richtung" value="runter" disabled={i === r.gruppen.length - 1} aria-label="{g.name} nach hinten"><Icon name="runter" groesse={16} /></button>
					</form>
				</div>

				<p class="sub">2 × {g.halbzeit} min, Halbzeitpause {g.halbzeitpause} min, nach dem Spiel {g.pauseNachSpiel} min · {g.spiele.length} Spiele</p>

				<details class="einstellungen">
				<summary><Icon name="weiter" groesse={15} />Spielzeiten und Ablauf</summary>
				<form method="POST" action="?/gruppeAendern" use:enhance class="bar" style="align-items:end">
					<input type="hidden" name="id" value={g.id} />
					<label class="f">Halbzeit<input name="halbzeit" type="number" min="3" max="15" value={g.halbzeit} /></label>
					<label class="f">Halbzeitpause<input name="halbzeitpause" type="number" min="0" max="15" value={g.halbzeitpause} /></label>
					<label class="f">Pause nach Spiel<input name="pauseNachSpiel" type="number" min="0" max="30" value={g.pauseNachSpiel} /></label>
					{#if mehrFelder}
						<label class="f">Spielfeld
							<select name="feld">
								<option value="auto" selected={g.feld === 'auto'}>Automatisch</option>
								{#each Array.from({ length: r.felder }, (_, k) => k + 1) as n}<option value={n} selected={g.feld === String(n)}>Feld {n}</option>{/each}
							</select>
						</label>
					{:else}<input type="hidden" name="feld" value={g.feld} />{/if}
					<label class="f">Im Wechsel mit
						<select name="wechselMit">
							<option value="">– eigener Ablauf –</option>
							{#each r.gruppen.filter((x) => x.id !== g.id) as o (o.id)}<option value={o.id} selected={!!g.zyklus && o.zyklus === g.zyklus}>{o.name}</option>{/each}
						</select>
					</label>
					<button>Speichern</button>
				</form>
				<form method="POST" action="?/gruppeLoeschen" use:enhance={({ cancel }) => { if (!confirm(`Gruppe ${g.name} mit allen Spielen löschen? Das lässt sich nicht rückgängig machen.`)) cancel(); }}>
					<input type="hidden" name="id" value={g.id} />
					<button class="sm danger">Gruppe löschen</button>
				</form>
				</details>

				<div>
					{#each g.mannschaften as gm (gm.mannschaftId)}
						<div class="row team">
							<b>{gm.mannschaft.name}</b>
							<span class="bar">
								<form method="POST" action="?/mannschaftVerschieben" use:enhance>
									<input type="hidden" name="mannschaftId" value={gm.mannschaftId} />
									<input type="hidden" name="von" value={g.id} />
									<select name="nach" aria-label="{gm.mannschaft.name} in andere Gruppe" onchange={absenden}>
										{#each r.gruppen as o (o.id)}<option value={o.id} selected={o.id === g.id}>{o.name}</option>{/each}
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
			</div>
		{/each}
	</div>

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
