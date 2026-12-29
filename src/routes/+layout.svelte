<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { ModeWatcher, Toast, Tooltip } from '@fykyby/svelte-ui';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<ModeWatcher synchronousModeChanges disableTransitions={false} />
<Toast.Toaster />
<Tooltip.Provider>
	{@render children()}
</Tooltip.Provider>
