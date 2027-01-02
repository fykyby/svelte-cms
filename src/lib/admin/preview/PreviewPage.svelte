<script lang="ts">
	import { EmptyState } from '@fykyby/svelte-ui';
	import FileXIcon from '@lucide/svelte/icons/file-x';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import type { CmsConfig } from '../../core/config.js';
	import { readListQuery } from '../../core/pagination.js';
	import { isReservedPath, previewPath } from '../../core/paths.js';
	import { readListParams } from '../../core/visitors.js';
	import { getSiteVersion } from '../../remote/activity.remote.js';
	import { getPreview } from '../../remote/preview.remote.js';
	import PageView from '../../site/PageView.svelte';
	import LanguageProvider from '../LanguageProvider.svelte';
	import { pollWhileActive } from '../presence/poll-while-active.svelte.js';
	import BrokenPart from './BrokenPart.svelte';
	import PreviewBar from './PreviewBar.svelte';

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
	{#if !preview}<title>{m.nothing_to_preview()}</title>{/if}
</svelte:head>

{#if preview}
	<PageView {config} page={preview.content}>
		{#snippet broken(label)}<BrokenPart {label} />{/snippet}
	</PageView>
{:else}
	<main>
		<EmptyState.Root class="py-16">
			<EmptyState.Icon><FileXIcon /></EmptyState.Icon>
			<EmptyState.Header>
				<EmptyState.Title level={1}>{m.nothing_to_preview()}</EmptyState.Title>
				<EmptyState.Description>
					{m.there_is_no_page_or_item_at({ path })}
				</EmptyState.Description>
			</EmptyState.Header>
		</EmptyState.Root>
	</main>
{/if}

<!-- Above whatever the site has at the edges of the window. Not a text of the page, so the checks leave
     it out. -->
<LanguageProvider wholePage={!preview}>
	{#snippet children(lang)}
		<div
			data-cms-ignore
			{lang}
			class="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col print:hidden"
		>
			<PreviewBar {config} {preview} />
		</div>
	{/snippet}
</LanguageProvider>
