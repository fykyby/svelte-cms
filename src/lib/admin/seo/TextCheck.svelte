<script lang="ts">
	import { Spinner } from '@fykyby/svelte-ui';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
	import { untrack } from 'svelte';
	import type { CmsConfig } from '../../core/config.js';
	import type { FocusTarget, SearchFocus } from '../../core/search-focus.js';
	import { checkText } from '../../core/text/check.js';
	import { findLanguage } from '../../core/text/language.js';
	import { getDraftText } from '../../remote/admin-seo.remote.js';
	import SearchPhrases from './SearchPhrases.svelte';
	import TextFindings from './TextFindings.svelte';

	interface Props {
		config: CmsConfig;
		target: FocusTarget;
		focus: SearchFocus;
		/** Where the saved draft is shown. Undefined if it can't be. */
		path?: string;
		/** Why not. */
		problem?: string;
		/** See `SeoPanel`. */
		draft: object;
		unsaved: boolean;
		passage?: string;
		onchoose: (passage: string) => void;
	}

	/** What a page or an item should be found for, and what could be better in its saved text. */
	let { config, target, focus, path, problem, draft, unsaved, passage, onchoose }: Props = $props();

	const language = $derived(findLanguage(config.locale));
	// Not awaited, so that the last results stay while the text is read again.
	const saved = $derived(path === undefined ? undefined : getDraftText(path));
	const page = $derived(saved?.current);

	let checked = untrack(() => draft);
	$effect(() => {
		if (draft === checked) return;
		checked = draft;
		// If this fails, the query says so.
		void untrack(() => saved?.refresh().catch(() => undefined));
	});

	const check = $derived(
		page && language && path !== undefined
			? checkText(
					page.text,
					{ title: page.title, description: page.description, path },
					focus,
					language
				)
			: undefined
	);
</script>

<SearchPhrases {target} {focus}>
	{#if check?.placements.length}
		<ul class="grid grid-cols-1 gap-2" aria-label="Where the main phrase is">
			{#each check.placements as { place, found } (place)}
				<li class="flex items-center gap-2">
					{#if found}
						<CircleCheckIcon class="size-4 shrink-0 text-success-text" aria-hidden="true" />
					{:else}
						<CircleDashedIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					{/if}
					<span class={[!found && 'text-muted-foreground']}>
						{found ? 'In' : 'Not in'} the {place}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</SearchPhrases>

<section class="grid grid-cols-1 gap-3" aria-label="Text Check">
	<div class="flex items-center justify-between gap-3">
		<h3 class="text-headline">Text Check</h3>
		<!-- Only while the text is read again. The first time, there is room for it below. -->
		{#if page && saved?.loading}<Spinner.Root label="Checking the text" />{/if}
	</div>
	{#if problem}
		<p class="text-muted-foreground">The text can't be checked yet. {problem}.</p>
	{:else if saved?.error || page === null}
		<p class="text-destructive-text" role="alert">
			The text couldn't be checked, as the page doesn't open.
		</p>
	{:else if page}
		<p class="text-footnote text-muted-foreground">
			Hints for what is saved, not a score. Google doesn't rate texts like this, so follow only
			those that make it better for readers.
		</p>
		{#if unsaved}
			<p class="text-footnote text-warning-text">Save your changes to check them too.</p>
		{/if}
		<div class="grid grid-cols-1 gap-6 pt-2">
			{#if check?.phrases.length}
				<TextFindings
					title="Use of the phrases"
					findings={check.phrases}
					none=""
					chosen={passage}
					{onchoose}
				/>
			{/if}
			{#if check}
				<TextFindings
					title="Easy to read"
					findings={check.readability}
					none="Nothing to improve."
					chosen={passage}
					{onchoose}
				/>
			{:else}
				<p class="text-muted-foreground">
					Texts in the language of this site can't be checked yet.
				</p>
			{/if}
			<TextFindings
				title="Headings"
				findings={page.headings.map((text) => ({ text, excerpts: [] }))}
				none="They are in order."
				{onchoose}
			/>
			{#if check}
				<p class="text-footnote text-muted-foreground">
					{check.words.toLocaleString('en')}
					{check.words === 1 ? 'word' : 'words'}, without menus, the header and the footer.
				</p>
			{/if}
		</div>
	{:else if saved}
		<Spinner.Root label="Checking the text" class="my-8 size-6 justify-self-center" />
	{/if}
</section>
