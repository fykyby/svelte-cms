<script lang="ts">
	import { Button, Heading, Sidebar } from '@fykyby/svelte-ui';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		/** Buttons for the whole page, on the right. */
		actions?: Snippet;
	}

	let { title, actions }: Props = $props();
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<header class="flex items-center gap-3">
	<Sidebar.Trigger
		class={[Button.buttonVariants({ variant: 'outline', size: 'icon' }), 'md:hidden']}
	/>
	<Heading.Root level={1} class="min-w-0 flex-1 truncate text-title-3">{title}</Heading.Root>
	{@render actions?.()}
</header>
