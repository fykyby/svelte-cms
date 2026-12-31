<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { previewPath, TEXT_CHECK_HASH } from '../../core/paths.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import type { FocusTarget } from '../../core/search-focus.js';
	import { getSearchFocus } from '../../remote/admin-search-focus.remote.js';
	import { hasSearchConsole } from '../../remote/admin-search-performance.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import PageNumbers from '../search-performance/PageNumbers.svelte';
	import SearchPhrases from './SearchPhrases.svelte';

	interface Props {
		target: FocusTarget;
		preview: PreviewTarget;
		/** Where visitors find it. Left out if it isn't live. */
		livePath?: string;
		onclose: () => void;
	}

	/**
	 * What there is about one page or item for search engines, apart from its draft: the title and
	 * description are in the settings of a page, and in the fields of an item.
	 */
	let { target, preview, livePath, onclose }: Props = $props();

	let open = $state(true);
	const focus = $derived(await getSearchFocus(target));
	const isConnected = $derived(await hasSearchConsole());
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>SEO</Dialog.Title>
			<Dialog.Description>
				What people should find this {target.kind} for, and how they do. Its title and description are
				in {target.kind === 'page' ? 'the page settings' : 'its fields'}.
			</Dialog.Description>
		</Dialog.Header>
		<DialogScroll>
			<SearchPhrases {target} {focus} />
			<section class="grid grid-cols-1 gap-3">
				<div class="flex items-center justify-between gap-3">
					<h3 class="text-headline">Text Check</h3>
					{#if 'path' in preview}
						<Button.Root
							variant="outline"
							size="sm"
							href={previewPath(preview.path) + TEXT_CHECK_HASH}
							target="_blank"
						>
							Check text
						</Button.Root>
					{/if}
				</div>
				<p class="text-muted-foreground">
					{'path' in preview
						? 'The preview shows how easy the saved text is to read, and how it uses the phrases.'
						: `The text is checked in the preview. ${preview.problem}.`}
				</p>
			</section>
			{#if livePath && isConnected}
				<!-- Cards are darker than dialogs in dark mode, so here they get the color of the dialog. -->
				<section class="grid grid-cols-1 gap-3 [--glass-bg:var(--glass-bg-thick)]">
					<h3 class="text-headline">In Google</h3>
					<PageNumbers path={livePath} />
				</section>
			{/if}
		</DialogScroll>
	</Dialog.Content>
</Dialog.Root>
