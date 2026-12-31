<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
	import XIcon from '@lucide/svelte/icons/x';
	import type { CmsConfig } from '../../core/config.js';
	import { findHeadingProblems } from '../../core/headings.js';
	import type { PagePreview } from '../../core/preview.js';
	import { INTENTS, type FocusTarget } from '../../core/search-focus.js';
	import { checkText } from '../../core/text/check.js';
	import { findLanguage } from '../../core/text/language.js';
	import { getSearchFocus } from '../../remote/admin-search-focus.remote.js';
	import FocusDialog from './FocusDialog.svelte';
	import { findPassages, markPassages, scrollToPassage } from './passages.js';
	import TextFindings from './TextFindings.svelte';

	interface Props {
		config: CmsConfig;
		preview: PagePreview;
		path: string;
		/** What the page is in, without the parts of the preview. */
		root: HTMLElement;
		onclose: () => void;
	}

	/** What could be better in the text of the page that is previewed. */
	let { config, preview, path, root, onclose }: Props = $props();

	/** How long to wait after a change, as many usually come at once. */
	const DELAY_MS = 200;

	const target = $derived<FocusTarget>(
		preview.item ? { kind: 'item', id: preview.item.id } : { kind: 'page', id: preview.page }
	);
	const focus = $derived(await getSearchFocus(target));
	const language = $derived(findLanguage(config.locale));

	// What visitors read comes from the app's components, so it is read from the page itself.
	// A new object each time, as the elements may be others although the HTML is the same.
	let page = $state.raw({ html: '' });
	const html = $derived(page.html);
	$effect(() => {
		const read = () => {
			page = { html: root.innerHTML };
		};
		read();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const observer = new MutationObserver(() => {
			clearTimeout(timer);
			timer = setTimeout(read, DELAY_MS);
		});
		observer.observe(root, { childList: true, characterData: true, subtree: true });
		return () => {
			observer.disconnect();
			clearTimeout(timer);
		};
	});

	const headings = $derived(
		html ? findHeadingProblems(html).map((text) => ({ text, excerpts: [] })) : []
	);
	const check = $derived.by(() => {
		if (!language || !html) return;
		const { title, description = '' } = preview.content;
		return checkText(html, { title, description, path }, focus, language);
	});
	const passages = $derived([
		...new Set(
			[...(check?.phrases ?? []), ...(check?.readability ?? [])].flatMap(({ excerpts }) => excerpts)
		)
	]);

	let chosen = $state<string>();
	let editing = $state(false);

	$effect(() => {
		void page;
		const found = findPassages(root, passages);
		markPassages('cms-passage', [...found.values()].flat());
		markPassages('cms-chosen-passage', (chosen !== undefined && found.get(chosen)) || []);
	});
	$effect(() => () => {
		markPassages('cms-passage', []);
		markPassages('cms-chosen-passage', []);
	});

	function choose(passage: string) {
		chosen = passage;
		scrollToPassage(findPassages(root, [passage]).get(passage)?.[0]);
	}
</script>

<!-- Stays at the top while the rest scrolls. -->
<div class="flex shrink-0 items-center justify-between gap-3 border-b px-(--card-padding) py-4">
	<h2 class="text-title-3">Text check</h2>
	<Button.Root
		variant="secondary"
		size="icon-sm"
		aria-label="Close the text check"
		onclick={onclose}
	>
		<XIcon />
	</Button.Root>
</div>
<!-- `relative` keeps hidden inputs from making it longer. -->
<div
	class="relative grid min-h-0 flex-1 grid-cols-1 content-start gap-6 overflow-y-auto overscroll-contain p-(--card-padding)"
>
	<p class="text-footnote text-muted-foreground">
		Hints for what is saved, not a score. Google doesn't rate texts like this, so follow only those
		that make it better for readers.
	</p>

	<section class="grid grid-cols-1 gap-3">
		<div class="flex items-center justify-between gap-3">
			<h3 class="text-headline">Search phrases</h3>
			<Button.Root variant="outline" size="sm" onclick={() => (editing = true)}>
				{focus.phrase ? 'Change' : 'Add'}
			</Button.Root>
		</div>
		{#if focus.phrase}
			<p class="font-medium break-words">{focus.phrase}</p>
		{:else}
			<p class="text-muted-foreground">Say what people should find this {target.kind} for.</p>
		{/if}
		{#if focus.more.length}
			<p class="text-footnote break-words text-muted-foreground">Also {focus.more.join(', ')}</p>
		{/if}
		{#if focus.intent}
			<p class="text-footnote text-muted-foreground">People want to: {INTENTS[focus.intent]}</p>
		{/if}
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
	</section>

	{#if check}
		{#if check.phrases.length}
			<TextFindings
				title="Use of the phrases"
				findings={check.phrases}
				none=""
				{chosen}
				onchoose={choose}
			/>
		{/if}
		<TextFindings
			title="Easy to read"
			findings={check.readability}
			none="Nothing to improve."
			{chosen}
			onchoose={choose}
		/>
	{:else if !language}
		<p class="text-muted-foreground">Texts in the language of this site can't be checked yet.</p>
	{/if}
	<TextFindings title="Headings" findings={headings} none="They are in order." onchoose={choose} />
	{#if check}
		<p class="text-footnote text-muted-foreground" role="status">
			{check.words.toLocaleString('en')}
			{check.words === 1 ? 'word' : 'words'}, without menus, the header and the footer.
		</p>
	{/if}
</div>

{#if editing}
	<FocusDialog {target} current={focus} onclose={() => (editing = false)} />
{/if}
