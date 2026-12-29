<script lang="ts">
	import { Button, Heading, Sidebar } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		back?: { href: string; label: string };
		/** Shown next to the title. */
		status?: Snippet;
		/** Buttons for the whole page, on the right of the header. */
		actions?: Snippet;
		children: Snippet;
	}

	let { title, back, status, actions, children }: Props = $props();
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<!-- Stays at the top while the page scrolls. The header and the content have the same padding, so
     their edges line up. The title is as tall as a button, so that a header without buttons has
     the same height. On small screens, buttons that don't fit go under it. Actions can use
     container queries to depend on the space in the header. -->
<header
	class="@container sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-glass-edge glass px-6 py-3 glass-docked"
>
	<Sidebar.Trigger
		class={[Button.buttonVariants({ variant: 'outline', size: 'icon' }), 'md:hidden']}
	/>
	{#if back}
		<Button.Root href={back.href} variant="outline" size="icon" aria-label={back.label}>
			<ArrowLeftIcon />
		</Button.Root>
	{/if}
	<!-- Where there is little space, the status goes under the title instead of cutting it off. -->
	<div class="flex min-h-10 min-w-28 flex-1 flex-wrap items-center gap-x-3 gap-y-1 @xl:flex-nowrap">
		<Heading.Root level={1} class="truncate text-title-3">{title}</Heading.Root>
		{@render status?.()}
	</div>
	{#if actions}
		<div class="flex items-center gap-3">{@render actions()}</div>
	{/if}
</header>

<!-- `grid-cols-1` keeps long text from making the page wider than a small screen. -->
<div class="grid grid-cols-1 gap-6 p-6">
	{@render children()}
</div>
