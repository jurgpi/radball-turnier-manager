<script lang="ts">
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const bis = (d: Date) => new Date(d).toLocaleString('de-AT', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Vienna' });
	const AUFGABE: Record<string, string> = {
		gericht: 'Du bedienst in der Halle die Spieluhr und gibst Tore und Strafen ein.',
		kommissaer: 'Du bedienst Uhr, Tore und Strafen und kannst Ergebnisse nachtragen und korrigieren.',
		leitung: 'Du planst Bewerbe, Runden, Gruppen und den Zeitplan und leitest den Turniertag.'
	};
</script>

<svelte:head><title>Einladung · Radball Turniermanager</title></svelte:head>

<div class="page einladung">
	<div class="panel">
		{#if data.angemeldet}
			<h1>Du bist schon angemeldet</h1>
			<p>Du bist als {data.angemeldet} angemeldet und brauchst diese Einladung nicht. Ist sie für jemand anderen, öffnet diese Person den Link auf ihrem eigenen Gerät.</p>
			<a class="btn p gross" href="/">Zu den Bewerben</a>
		{:else if !data.einladung}
			<h1>Einladung nicht mehr gültig</h1>
			<p>Der Link ist abgelaufen, wurde zurückgezogen oder schon verwendet. Bitte lass dir einen neuen schicken.</p>
			<p class="sub">Du hast dich damit bereits einmal angemeldet? Dann geht es hier weiter:</p>
			<a class="btn gross" href="/login">Zur Anmeldung</a>
		{:else}
			<h1>Einladung zum Radball Turniermanager</h1>
			<p>Du wurdest als <b>{data.einladung.rolle}</b> eingeladen. {AUFGABE[data.einladung.kennung] ?? ''}</p>
			{#if data.google}
				<a class="btn p gross" href="/auth/google?einladung={encodeURIComponent(data.token)}">Mit Google annehmen</a>
				<p class="note">Wir speichern Name und E-Mail-Adresse deines Google-Kontos, damit du dich künftig damit anmelden kannst. Der Link gilt für eine Person, bis {bis(data.einladung.ablauf)} Uhr.</p>
			{:else}
				<p class="note">Google-Anmeldung ist auf diesem Server noch nicht eingerichtet.</p>
			{/if}
		{/if}
	</div>
</div>

<style>
	.einladung { max-width: 560px; margin: 6vh auto 0; }
	p { margin: 0; }
	.gross { min-height: 52px; font-size: 17px; }
</style>
