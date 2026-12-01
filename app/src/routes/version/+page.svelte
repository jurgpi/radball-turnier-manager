<script lang="ts">
	import { AENDERUNGEN } from '#lib/aenderungen.ts';
	import { VERSION } from '#lib/version.ts';

	const REPO = 'https://github.com/jurgpi/radball-turnier-manager';
	const commitRein = VERSION.commit.replace(/\+$/, '');
	const gebaut = new Date(VERSION.build).toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Vienna' });
	const datum = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
</script>

<div class="page">
	<div class="bar"><h1>Version</h1></div>
	<div class="panel">
		<div class="row"><span>Version</span><b>{VERSION.nummer}</b></div>
		<div class="row">
			<span>Commit</span>
			{#if commitRein}<a href="{REPO}/commit/{commitRein}" target="_blank" rel="noopener"><code>{VERSION.commit}</code></a>{:else}<span>unbekannt</span>{/if}
		</div>
		<div class="row"><span>Gebaut</span><span>{gebaut}</span></div>
		{#if VERSION.commit.endsWith('+')}<p class="note">„+“: lokaler Stand mit noch nicht eingecheckten Änderungen.</p>{/if}
	</div>

	<div class="panel">
		<div class="bar">
			<span><b>Hallen-Laptop (Windows)</b><br /><small class="sub">Installer der neuesten Version – nicht signiert, Windows warnt daher einmal.</small></span>
			<span class="sp"></span>
			<a class="btn p" href="{REPO}/releases/latest" target="_blank" rel="noopener">Herunterladen ↗</a>
		</div>
	</div>

	<h2>Änderungen</h2>
	{#each AENDERUNGEN as a (a.version)}
		<section class="panel" class:aktuell={a.version === VERSION.nummer}>
			<div class="bar">
				<h3>{a.version} · {a.titel}</h3>
				<span class="sp"></span>
				{#if a.version === VERSION.nummer}<span class="pill l">läuft</span>{/if}
				<span class="sub">{datum(a.datum)}</span>
			</div>
			<ul>{#each a.punkte as p (p)}<li>{p}</li>{/each}</ul>
		</section>
	{/each}
	<p class="note">Versionsschema: Hauptversion.Neue Funktion.Korrektur. 0.x ist der Entwicklungsstand vor dem ersten echten Turnier.</p>
</div>

<style>
	.panel.aktuell { outline: 2px solid var(--en); }
	ul { margin: 0; padding-left: 20px; }
	code { font-family: var(--mono); }
	.sp { flex: 1; }
</style>
