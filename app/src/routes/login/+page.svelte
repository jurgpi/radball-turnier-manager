<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const fehler = $derived(form?.fehler ?? data.fehler);
	const pinName = $derived(form && 'name' in form ? String(form.name ?? '') : '');
</script>

<div class="page anmelden">
	<div class="panel">
		<h1>Anmelden</h1>
		<p class="sub">Für Planung, Wettkampfgericht, Ergebnisse und Verwaltung. Anzeigetafel und Tabellen sind ohne Anmeldung offen.</p>
		{#if fehler}<p class="err" role="alert">{fehler}</p>{/if}

		{#if data.halle}
			<a class="btn p gross" href="/auth/halle/start?ziel={encodeURIComponent(data.ziel)}">Anmelden über den Server</a>
			<p class="note">Hallen-Laptop: Die Anmeldung läuft einmal über <code>{data.halle}</code> (mit Google). Danach bleibst du auf diesem Gerät 30 Tage angemeldet – auch ohne Internet.</p>
			{#if data.pinRollen.length}
				<details class="pin" open={!!pinName}>
					<summary>Notfall-Anmeldung mit PIN</summary>
					<form method="POST" action="?/pin" class="pinform">
						<input type="hidden" name="ziel" value={data.ziel} />
						<label class="f">Dein Name <input name="name" required minlength="2" maxlength="40" autocomplete="name" value={pinName} /></label>
						<label class="f">Rolle
							<select name="rolle" required>{#each data.pinRollen as r (r.rolle)}<option value={r.rolle}>{r.name}</option>{/each}</select>
						</label>
						<label class="f">PIN <input name="pin" type="password" inputmode="numeric" required autocomplete="off" /></label>
						<button class="p">Mit PIN anmelden</button>
					</form>
					<p class="note">Die PIN bekommst du von der Turnierleitung. Die Anmeldung gilt einen Turniertag; im Protokoll steht dein Name mit „(PIN)“.</p>
				</details>
			{/if}
		{:else if data.google}
			<a class="btn p gross" href="/auth/google?ziel={encodeURIComponent(data.ziel)}">Mit Google anmelden</a>
			<p class="note">Zugang hat, wer von der Administration eingeladen oder mit seiner Google-E-Mail-Adresse eingetragen wurde.</p>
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
	.pin { border-top: 1px solid var(--line); padding-top: 10px; }
	.pin summary { cursor: pointer; font-weight: 600; min-height: 32px; }
	.pinform { display: grid; gap: 10px; margin: 10px 0; }
	.pinform input, .pinform select { width: 100%; min-height: 44px; }
</style>
