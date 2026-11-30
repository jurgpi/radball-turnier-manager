<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap"
	/>
	<title>Radball Turniermanager</title>
</svelte:head>

<div class="wrap">
	<header class="kopf">
		<a href="/" class="marke">Radball Turniermanager</a>
		<span class="pill d">Entwicklungsstand</span>
	</header>
	{@render children()}
</div>

<style>
	.kopf {
		display: flex;
		align-items: center;
		gap: 12px;
		padding-block: 12px;
		border-bottom: 1px solid var(--line);
	}
	.marke {
		font-family: var(--display);
		font-weight: 800;
		font-size: 24px;
		color: var(--fg);
		text-decoration: none;
	}
</style>
