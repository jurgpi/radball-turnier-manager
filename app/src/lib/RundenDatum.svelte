<script lang="ts">
	// Kalenderblatt für eine Runde (Tag groß, Monat klein)
	let { iso }: { iso: string } = $props();
	const t = $derived(new Date(`${iso}T12:00:00`));
</script>

<time datetime={iso}><b>{t.getDate()}</b>{t.toLocaleDateString('de-AT', { month: 'short' }).replace('.', '')}</time>

<style>
	time { flex: none; width: 52px; padding: 6px 0 5px; border-radius: 9px; background: var(--en-h); color: var(--en); display: flex; flex-direction: column; align-items: center; font-size: 12.5px; font-weight: 600; line-height: 1.2; }
	b { font-family: var(--display); font-size: 26px; font-weight: 800; line-height: 1; }
</style>
