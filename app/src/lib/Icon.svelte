<script lang="ts" module>
	// Ein Icon-Satz für Verwaltung und Fan-App: 24er-Raster, eine Strichstärke, Farbe vom Text.
	const PFADE = {
		hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>',
		runter: '<path d="M12 5v14M6 13l6 6 6-6"/>',
		zurueck: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
		weiter: '<path d="M9 5l7 7-7 7"/>',
		extern: '<path d="M8 16L18 6M10 6h8v8"/>',
		zu: '<path d="M6 6l12 12M18 6L6 18"/>',
		griff: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></g>',
		stern: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/>',
		live: '<circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M7.4 16.6a6.5 6.5 0 010-9.2M16.6 7.4a6.5 6.5 0 010 9.2M4.6 19.4a10.5 10.5 0 010-14.8M19.4 4.6a10.5 10.5 0 010 14.8"/>',
		uhr: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.3 2"/>',
		tabelle: '<rect x="4" y="4.5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16M9.5 9.5v10"/>',
		team: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.4-3.4 2.800-5.200 6-5.200s5.600 1.800 6 5.200M15.500 5.600a3.300 3.300 0 010 5.800M17.500 14.800c2 .7 3.200 2.300 3.500 4.700"/>',
		teilen: '<path d="M12 15V4M8 7.500L12 3.500l4 4M7 11H5.500v9h13v-9H17"/>',
		glocke: '<path d="M6 16.500V11a6 6 0 0112 0v5.500l1.500 1.500h-15zM10 20.500h4"/>'
	};
	export type IconName = keyof typeof PFADE;
</script>

<script lang="ts">
	let { name, groesse = 18, voll = false }: { name: IconName; groesse?: number; voll?: boolean } = $props();
</script>

<svg width={groesse} height={groesse} viewBox="0 0 24 24" fill={voll ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html PFADE[name]}</svg>

<style>
	svg { flex: none; display: block; }
</style>
