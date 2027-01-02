<script lang="ts">
	import { Badge, Button, Heading, Sidebar } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ConstructionIcon from '@lucide/svelte/icons/construction';
	import SearchXIcon from '@lucide/svelte/icons/search-x';
	import type { Snippet } from 'svelte';
	import { m } from '../paraglide/messages.js';
	import { getSiteStatus } from '../remote/admin-site-settings.remote.js';

	interface Props {
		title: string;
		back?: { href: string; label: string };
		/** Shown on the right. */
		status?: Snippet;
		/**
		 * At least as high as the window. Content with `flex-1 basis-0` gets the height that is left, and
		 * can scroll by itself.
		 */
		fill?: boolean;
		children: Snippet;
	}

	let { title, back, status, fill = false, children }: Props = $props();

	const site = $derived(await getSiteStatus());
</script>

<svelte:head>
	<title>{title} - CMS</title>
</svelte:head>

<!-- Clipped for the panel for SEO, which slides in from the edge of the screen. -->
<div class={[fill && 'flex min-h-svh flex-col overflow-x-clip']}>
	<!-- Stays at the top while the page scrolls, and always has the same height: what doesn't fit is cut
     off from the title. Buttons go in a `Toolbar`. The header and the content have the same padding,
     so their edges line up. -->
	<header
		class="sticky top-0 z-20 flex h-16 items-center gap-6 border-b border-glass-edge glass px-6 glass-docked"
	>
		<Sidebar.Trigger
			class={[Button.buttonVariants({ variant: 'outline', size: 'icon' }), 'shrink-0 md:hidden']}
		/>
		{#if back}
			<Button.Root
				href={back.href}
				variant="outline"
				size="icon"
				class="shrink-0"
				aria-label={back.label}
			>
				<ArrowLeftIcon />
			</Button.Root>
		{/if}
		<Heading.Root level={1} class="min-w-0 flex-1 truncate text-title-3" {title}>
			{title}
		</Heading.Root>
		<!-- Only the icons on phones, to leave room for the title. -->
		{#if !site.indexed}
			<Badge.Root variant="warning" class="shrink-0">
				<SearchXIcon />
				<span class="max-sm:sr-only">{m.hidden_from_search()}</span>
			</Badge.Root>
		{/if}
		{#if site.maintenance}
			<Badge.Root variant="warning" class="shrink-0">
				<ConstructionIcon />
				<span class="max-sm:sr-only">{m.maintenance_mode()}</span>
			</Badge.Root>
		{/if}
		{#if status}<div class="flex shrink-0 gap-2">{@render status()}</div>{/if}
	</header>

	<!-- `grid-cols-1` keeps long text from making the page wider than a small screen. -->
	<div class={['gap-6 p-6', fill ? 'flex grow flex-col' : 'grid grid-cols-1']}>
		{@render children()}
	</div>
</div>
