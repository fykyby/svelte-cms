<script lang="ts">
	import { Alert, EmptyState, Spinner } from '@fykyby/svelte-ui';
	import FileXIcon from '@lucide/svelte/icons/file-x';
	import { onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { CmsConfig } from '../../core/config.js';
	import { readListQuery } from '../../core/pagination.js';
	import { isReservedPath, previewPath, TEXT_CHECK_HASH } from '../../core/paths.js';
	import { readListParams } from '../../core/visitors.js';
	import { getSiteVersion } from '../../remote/activity.remote.js';
	import { getPreview } from '../../remote/preview.remote.js';
	import PageView from '../../site/PageView.svelte';
	import { pollWhileActive } from '../presence/poll-while-active.svelte.js';
	import BrokenPart from './BrokenPart.svelte';
	import PreviewBar from './PreviewBar.svelte';
	import TextPanel from './TextPanel.svelte';

	interface Props {
		config: CmsConfig;
		/** Whose preview it is, like `/about`. */
		path: string;
	}

	/** What visitors would get at a path if every draft on the site were published. */
	let { config, path }: Props = $props();

	const address = $derived({
		path,
		page: readListQuery(page.url).page,
		params: readListParams(config, page.url)
	});
	const preview = $derived(await getPreview(address));

	let checking = $state(false);
	/** What the page is in. */
	let root = $state<HTMLElement>();
	onMount(() => {
		// The server doesn't know this part of an address.
		if (location.hash === TEXT_CHECK_HASH) checking = true;
	});

	/** Of what is shown. Unknown at first, as something may have been saved while the page loaded. */
	let version: string | undefined;

	// Shows what was saved in an editor without loading the page again, so it stays where it is.
	pollWhileActive(async () => {
		const latest = await getSiteVersion();
		if (latest === version) return false;
		await getPreview(address).refresh();
		version = latest;
		return true;
	}, 2000);

	// Components get the same addresses as on the live site, so what they lead to has to be led back
	// here. Back and Forward can still leave the preview.
	const toPreview = ({ pathname, search, hash }: Pick<URL, 'pathname' | 'search' | 'hash'>) =>
		isReservedPath(pathname) ? undefined : previewPath(pathname) + search + hash;

	/**
	 * Changes a link just before it is followed, also to a new tab. `beforeNavigate` alone isn't enough:
	 * SvelteKit doesn't call it while another navigation is still going on.
	 */
	function correctLink({ target }: Event) {
		const link = target instanceof Element ? target.closest('a') : null;
		if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin) return;
		const href = toPreview(link);
		if (href) link.href = href;
	}

	// For components that call `goto`.
	beforeNavigate(({ to, type, willUnload, cancel }) => {
		const href = to && !willUnload && type !== 'popstate' ? toPreview(to.url) : undefined;
		if (!href) return;
		cancel();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(href);
	});
</script>

<svelte:document onclickcapture={correctLink} onauxclickcapture={correctLink} />

<svelte:head>
	<meta name="robots" content="noindex" />
	{#if !preview}<title>Nothing to preview</title>{/if}
</svelte:head>

{#if preview}
	<!-- Makes room for the check: beside the page, or below it on phones, so that even the end of a
	     page can be scrolled above it. -->
	<div bind:this={root} class={checking ? 'max-lg:pb-[75svh] lg:pr-96' : 'contents'}>
		<PageView {config} page={preview.content}>
			{#snippet broken(label)}<BrokenPart {label} />{/snippet}
		</PageView>
	</div>
{:else}
	<main>
		<EmptyState.Root class="py-16">
			<EmptyState.Icon><FileXIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={1}>Nothing to preview</EmptyState.Title>
				<EmptyState.Description>
					There is no page or item at “{path}”, not even as a draft.
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	</main>
{/if}

<!-- Above whatever the site has at the edges of the window. -->
<div
	class={[
		'pointer-events-none fixed inset-3 z-50 flex flex-col justify-end gap-3 print:hidden',
		checking && preview && 'lg:right-99'
	]}
>
	{#if checking && preview && root}
		<!-- A sidebar, or a panel above the bar where there is no room for one. -->
		<div
			role="region"
			aria-label="Text Check"
			class="pointer-events-auto flex min-h-0 flex-col overflow-hidden text-subhead max-lg:max-h-[50svh] max-lg:rounded-chrome max-lg:glass-thick lg:fixed lg:inset-y-0 lg:right-0 lg:w-96 lg:border-l lg:border-glass-edge lg:glass lg:glass-docked"
		>
			<svelte:boundary>
				<TextPanel {config} {preview} {path} {root} onclose={() => (checking = false)} />
				{#snippet pending()}<Spinner.Root class="m-(--card-padding)" />{/snippet}
				{#snippet failed()}
					<Alert.Root variant="destructive" role="alert" class="m-(--card-padding) w-auto">
						<Alert.Title>The text couldn't be checked</Alert.Title>
					</Alert.Root>
				{/snippet}
			</svelte:boundary>
		</div>
	{/if}
	<PreviewBar {config} {preview} bind:checking />
</div>
