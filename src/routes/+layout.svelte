<script lang="ts">
	import './layout.css';
	import type { LayoutProps } from './$types';
	import { ModeWatcher, Toast, Tooltip } from '@fykyby/svelte-ui';

	let { children }: LayoutProps = $props();
</script>

<ModeWatcher synchronousModeChanges disableTransitions={false} />
<Toast.Toaster />
<Tooltip.Provider>
	{@render children()}
</Tooltip.Provider>
