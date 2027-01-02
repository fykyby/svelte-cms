<script lang="ts">
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { findLayout, type CmsConfig } from '../../core/config.js';
	import { normalizePath } from '../../core/paths.js';
	import { DESCRIPTION_LENGTH, getFullTitle, shorten, TITLE_LENGTH } from '../../core/seo.js';
	import { getLayoutDraft } from '../../remote/admin-layouts.remote.js';

	interface Props {
		config: CmsConfig;
		path: string;
		title: string;
		description: string;
		/** Its name. */
		layout: string;
	}

	/** About how a page looks in search results, while its settings are typed. */
	let { config, path, title, description, layout }: Props = $props();

	// Not awaited, so that the form never waits for it.
	const content = $derived(findLayout(config, layout) ? getLayoutDraft(layout) : undefined);
	const full = $derived(
		title.trim() && getFullTitle(config, layout, content?.current?.data, title.trim())
	);
	const text = $derived(description.trim());
	const address = $derived(
		[page.url.host, ...normalizePath(path).split('/').filter(Boolean)].join(' › ')
	);
</script>

{#snippet length(label: string, count: number, limit: number)}
	<span class={[count > limit && 'text-warning-text']}>
		{(count > limit ? m.length_of_cut_off : m.length_of)({ label, count, limit })}
	</span>
{/snippet}

<section class="grid grid-cols-1 gap-2" aria-label={m.search_result_preview()}>
	<p class="text-subhead font-medium">{m.in_search_results()}</p>
	<div class="grid grid-cols-1 gap-1 rounded-panel border p-4">
		<p class="truncate text-footnote text-muted-foreground">{address}</p>
		<p class="font-medium break-words">{full ? shorten(full, TITLE_LENGTH) : m.no_title_yet()}</p>
		<p class="text-footnote break-words text-muted-foreground">
			{text ? shorten(text, DESCRIPTION_LENGTH) : m.without_a_description_search_engines_choose_a()}
		</p>
	</div>
	<p class="grid gap-1 text-footnote text-muted-foreground">
		{@render length(m.title(), full.length, TITLE_LENGTH)}
		{@render length(m.description(), text.length, DESCRIPTION_LENGTH)}
	</p>
</section>
