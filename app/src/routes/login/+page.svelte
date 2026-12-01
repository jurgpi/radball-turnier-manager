<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const fehler = $derived(form?.fehler ?? data.fehler);
</script>

<div class="page anmelden">
	<div class="panel">
		<h1>Anmelden</h1>
		<p class="sub">Für Planung, Wettkampfgericht, Ergebnisse und Verwaltung. Anzeigetafel und Tabellen sind ohne Anmeldung offen.</p>
		{#if fehler}<p class="err" role="alert">{fehler}</p>{/if}

		{#if data.halle}
			<a class="btn p gross" href="/auth/halle/start?ziel={encodeURIComponent(data.ziel)}">Anmelden über den Server</a>
			<p class="note">Hallen-Laptop: Die Anmeldung läuft einmal über <code>{data.halle}</code> (mit Google). Danach bleibst du auf diesem Gerät 30 Tage angemeldet – auch ohne Internet.</p>
		{:else if data.google}
			<a class="btn p gross" href="/auth/google?ziel={encodeURIComponent(data.ziel)}">Mit Google anmelden</a>
			<p class="note">Zugang hat, wer von der Administration mit seiner Google-E-Mail-Adresse eingetragen wurde.</p>
		{:else}
			<p class="note">Google-Anmeldung ist auf diesem Server noch nicht eingerichtet.</p>
		{/if}

		{#if data.test}
			<h3>Test-Anmeldung (nur Entwicklung)</h3>
			<form method="POST" action="?/test" class="bar">
				<input type="hidden" name="ziel" value={data.ziel} />
				{#each Object.entries(data.rollen) as [rolle, name] (rolle)}
					<button name="rolle" value={rolle}>{name}</button>
				{/each}
			</form>
		{/if}
	</div>
</div>

<style>
	.anmelden { max-width: 560px; margin: 8vh auto 0; }
	.panel { display: flex; flex-direction: column; gap: 12px; }
	.gross { justify-content: center; min-height: 52px; font-size: 17px; text-align: center; }
	h3 { margin-top: 12px; }
</style>
