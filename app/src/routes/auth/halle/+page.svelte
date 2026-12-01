<script lang="ts">
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<div class="page anmelden">
	<div class="panel">
		<h1>Hallen-Laptop anmelden</h1>
		<p>Der Hallen-Laptop unter <code>{data.laptop}</code> möchte dich anmelden als:</p>
		<p class="wer"><b>{data.name}</b> · {data.rolle}</p>
		<p class="sub">Die Anmeldung gilt dort 30 Tage, auch wenn die Halle kein Internet hat. Nur bestätigen, wenn du gerade selbst am Laptop bzw. an einem Gerät im Hallen-WLAN anmeldest.</p>
		{#if form?.fehler}<p class="err" role="alert">{form.fehler}</p>{/if}
		<form method="POST"><button class="p gross">Ja, am Hallen-Laptop anmelden</button></form>
	</div>
</div>

<style>
	.anmelden { max-width: 560px; margin: 8vh auto 0; }
	.wer { font-size: 18px; }
	.gross { min-height: 52px; width: 100%; justify-content: center; font-size: 17px; }
	code { font-family: var(--mono); }
</style>
