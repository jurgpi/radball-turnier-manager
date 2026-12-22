<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const rollen = $derived(Object.entries(data.rollen));
	const datum = (d: Date | null) => (d ? new Date(d).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Vienna' }) : '–');
	// Rolle direkt beim Auswählen speichern
	// Einladungslink weitergeben
	const link = $derived(form && 'link' in form ? { url: String(form.link), rolle: String(form.linkRolle), bis: form.linkBis as Date } : null);
	const text = $derived(link ? `Einladung zum Radball Turniermanager als ${link.rolle}. Bitte den Link öffnen und mit Google anmelden (gültig bis ${datum(link.bis)}, für eine Person):` : '');
	let kopiert = $state('');
	let feld = $state<HTMLInputElement>();
	const kannTeilen = typeof navigator !== 'undefined' && 'share' in navigator;
	$effect(() => {
		if (link) feld?.scrollIntoView({ block: 'center' });
	});
	async function kopieren() {
		if (!link) return;
		try {
			await navigator.clipboard.writeText(link.url);
			kopiert = link.url;
		} catch {
			feld?.select(); // ohne Zugriff auf die Zwischenablage: markieren, dann Strg+C
		}
	}
	const teilen = () => link && navigator.share({ title: 'Radball Turniermanager', text, url: link.url }).catch(() => {});
	const absenden = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<div class="page">
	<div class="bar"><h1>Benutzer</h1></div>
	<p class="sub">Anmelden kann sich nur, wer eingeladen wurde oder hier mit seiner Google-E-Mail-Adresse eingetragen ist. Anzeigetafel und Tabellen brauchen keine Anmeldung.</p>
	{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
	{#if form?.ok}<p class="meldung" role="status">{form.ok}</p>{/if}

	{#if !data.halle}
		<section class="panel">
			<h2>Einladen</h2>
			<p class="sub">Link erstellen und verschicken. Die Person meldet sich damit mit ihrem Google-Konto an und bekommt die gewählte Rolle. Jeder Link gilt für eine Person.</p>
			<form method="POST" action="?/einladen" use:enhance class="felder drei">
				<label>Rolle
					<select name="rolle">{#each data.einladungRollen as r (r.rolle)}<option value={r.rolle}>{r.name}</option>{/each}</select>
				</label>
				<label>Gültig
					<select name="tage"><option value="1">1 Tag</option><option value="7" selected>7 Tage</option><option value="30">30 Tage</option></select>
				</label>
				<label>Für wen? (nur für dich) <input name="notiz" maxlength="60" autocomplete="off" placeholder="z. B. Zeitnehmer Dornbirn" /></label>
				<button class="p">Link erstellen</button>
			</form>
			{#if link}
				<div class="link" role="status">
					<b>Link für {link.rolle}, gültig bis {datum(link.bis)}</b>
					<input readonly value={link.url} bind:this={feld} onfocus={(e) => e.currentTarget.select()} aria-label="Einladungslink" />
					<div class="bar">
						<button type="button" class="p" onclick={kopieren}>{kopiert === link.url ? 'Kopiert' : 'Link kopieren'}</button>
						{#if kannTeilen}<button type="button" onclick={teilen}>Teilen</button>{/if}
						<a class="btn" href="https://wa.me/?text={encodeURIComponent(`${text} ${link.url}`)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
						<a class="btn" href="mailto:?subject={encodeURIComponent('Einladung zum Radball Turniermanager')}&body={encodeURIComponent(`${text}\n\n${link.url}`)}">E-Mail</a>
					</div>
					<small>Jetzt kopieren oder verschicken: Der Link wird aus Sicherheitsgründen nur dieses eine Mal angezeigt.</small>
				</div>
			{/if}
			{#if data.einladungen.length}
				<div>
					<h3>Offene Einladungen</h3>
					{#each data.einladungen as e (e.id)}
						<form method="POST" action="?/einladungLoeschen" use:enhance class="row">
							<input type="hidden" name="id" value={e.id} />
							<span><b>{data.rollen[e.rolle as keyof typeof data.rollen] ?? e.rolle}</b>{e.notiz ? ` · ${e.notiz}` : ''}<small>gültig bis {datum(e.ablauf)}, von {e.von}</small></span>
							<button class="sm">Zurückziehen</button>
						</form>
					{/each}
				</div>
			{/if}
		</section>
	{/if}

	<form method="POST" action="?/anlegen" use:enhance class="panel neu">
		<h3>Oder direkt eintragen</h3>
		<div class="felder">
			<label>Name <input name="name" required autocomplete="off" /></label>
			<label>Google-E-Mail <input name="email" type="email" required autocomplete="off" /></label>
			<label>Rolle
				<select name="rolle">{#each rollen as [r, n] (r)}<option value={r} selected={r === 'gericht'}>{n}</option>{/each}</select>
			</label>
			<button class="p">Eintragen</button>
		</div>
	</form>

	<div class="panel">
		<table>
			<thead><tr><th>Name</th><th>E-Mail</th><th>Rolle</th><th>Zuletzt angemeldet</th><th></th></tr></thead>
			<tbody>
				{#each data.liste as b (b.id)}
					<tr class:aus={!b.aktiv}>
						<td>{b.name}{#if b.id === data.ich} <span class="pill n">du</span>{/if}</td>
						<td class="mail">{b.email}</td>
						<td>
							{#if b.id === data.ich}
								{data.rollen[b.rolle as keyof typeof data.rollen] ?? b.rolle}
							{:else}
								<form method="POST" action="?/rolle" use:enhance>
									<input type="hidden" name="id" value={b.id} />
									<select name="rolle" aria-label="Rolle von {b.name}" onchange={absenden}>{#each rollen as [r, n] (r)}<option value={r} selected={r === b.rolle}>{n}</option>{/each}</select>
								</form>
							{/if}
						</td>
						<td>{datum(b.letzteAnmeldung)}</td>
						<td>
							{#if b.id !== data.ich}
								<form method="POST" action="?/aktiv" use:enhance>
									<input type="hidden" name="id" value={b.id} />
									<input type="hidden" name="aktiv" value={b.aktiv ? '0' : '1'} />
									<button class="sm">{b.aktiv ? 'Sperren' : 'Freischalten'}</button>
								</form>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="note">Rollen: <b>Wettkampfgericht</b> bedient Uhr, Tore und Strafen · <b>Kommissär</b> zusätzlich Ergebnisse nachtragen und korrigieren · <b>Turnierleitung</b> zusätzlich Planung · <b>Administration</b> zusätzlich Benutzer und Protokoll.</p>

	<section class="panel">
		<h2>Hallen-PIN</h2>
		<p class="sub">
			Notfall-Anmeldung am Hallen-Laptop, wenn jemand nicht über Google angemeldet werden kann (z. B. ohne Internet oder als Aushilfe).
			Am Laptop gibt man Name, Rolle und PIN ein; die Anmeldung gilt einen Turniertag. Im Protokoll steht „Name (PIN)“.
			Für die Administration gibt es bewusst keine PIN.
		</p>
		{#each data.pins as p (p.rolle)}
			<form method="POST" action="?/pin" use:enhance class="pinzeile">
				<input type="hidden" name="rolle" value={p.rolle} />
				<span class="pinrolle"><b>{p.name}</b><small>{p.geaendert ? `gesetzt am ${datum(p.geaendert)}` : 'keine PIN'}</small></span>
				<input name="pin" inputmode="numeric" pattern="\d{'{'}6,12{'}'}" autocomplete="new-password" placeholder="neue PIN (6–12 Ziffern)" aria-label="Neue PIN für {p.name}" />
				<button class="sm">Speichern</button>
				{#if p.geaendert}<button class="sm danger" name="loeschen" value="1" formnovalidate>Löschen</button>{/if}
			</form>
		{/each}
		<p class="note">PIN nur mündlich oder auf Papier an die Helfer in der Halle weitergeben und nach dem Turnier ändern. Ändern oder Löschen beendet alle PIN-Anmeldungen dieser Rolle.</p>
	</section>
</div>

<style>
	.pinzeile { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) auto auto; gap: 8px; align-items: center; border-bottom: 1px solid var(--line); padding: 6px 0; }
	@media (max-width: 700px) { .pinzeile { grid-template-columns: minmax(0, 1fr); } }
	.pinrolle { display: flex; flex-direction: column; }
	.pinrolle small { color: var(--grau); }
	.felder { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) auto auto; gap: 10px; align-items: end; }
	.felder.drei { grid-template-columns: auto auto minmax(0, 1fr) auto; }
	.link { background: var(--en-h); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
	.link input { width: 100%; font-family: var(--mono); font-size: 13px; }
	.link small, .row small { color: var(--grau); }
	.row small { display: block; }
	@media (max-width: 760px) { .felder, .felder.drei { grid-template-columns: minmax(0, 1fr); } }
	label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--grau); }
	.panel { overflow-x: auto; }
	.mail { word-break: break-all; }
	tr.aus td { color: var(--grau); text-decoration: line-through; }
	tr.aus td:last-child { text-decoration: none; }
</style>
