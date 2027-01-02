<script lang="ts">
	import { Button, Heading, Spinner } from '@fykyby/svelte-ui';
	import XIcon from '@lucide/svelte/icons/x';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { CmsConfig } from '../../core/config.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import type { FocusTarget } from '../../core/search-focus.js';
	import { getSearchFocus } from '../../remote/admin-search-focus.remote.js';
	import { hasSearchConsole } from '../../remote/admin-search-performance.remote.js';
	import FormPanel from '../editor/FormPanel.svelte';
	import PageNumbers from '../search-performance/PageNumbers.svelte';
	import { slideFromEdge } from './make-room.svelte.js';
	import TextCheck from './TextCheck.svelte';

	interface Props {
		config: CmsConfig;
		target: FocusTarget;
		preview: PreviewTarget;
		/** Where visitors find it. Left out if it isn't live. */
		livePath?: string;
		/** What is saved. Another object each time that it was loaded, as the text is checked again then. */
		draft: object;
		unsaved: boolean;
		/** The passage that the form shows. */
		passage?: string;
		onchoose: (passage: string) => void;
		onclose: () => void;
	}

	/**
	 * What there is about one page or item for search engines, next to its form: what it should be found
	 * for, how its text does that, and its numbers. The title and description are in the settings of a
	 * page, and in the fields of an item.
	 */
	let { config, target, preview, livePath, draft, unsaved, passage, onchoose, onclose }: Props =
		$props();

	const uid = $props.id();
	// Not awaited, as the form next to it must not wait for them.
	const focus = $derived(getSearchFocus({ kind: target.kind, id: target.id }));
	const isConnected = $derived(hasSearchConsole());
	const path = $derived('path' in preview ? preview.path : undefined);

	let panel = $state<HTMLElement>();
	$effect(() => {
		// On small screens it takes the place of a form that may have been scrolled.
		untrack(() => !matchMedia('(width >= 64rem)').matches && window.scrollTo({ top: 0 }));
		if (!panel) return;
		slideFromEdge(panel);
		panel.focus({ preventScroll: true });
	});
</script>

<div
	bind:this={panel}
	tabindex="-1"
	aria-labelledby={uid}
	role="group"
	class="relative flex min-h-0 flex-col outline-none"
>
	<FormPanel label={m.seo()}>
		{#snippet header()}
			<Heading.Root level={2} id={uid} class="text-headline">{m.seo()}</Heading.Root>
			<Button.Root
				variant="ghost"
				size="icon-sm"
				aria-label={m.close_the_seo_panel()}
				onclick={onclose}
			>
				<XIcon />
			</Button.Root>
		{/snippet}
		<div class="grid grid-cols-1 gap-8 text-subhead">
			{#if focus.current}
				<TextCheck
					{config}
					{target}
					focus={focus.current}
					{path}
					problem={'problem' in preview ? preview.problem : undefined}
					{draft}
					{unsaved}
					{passage}
					{onchoose}
				/>
			{:else if focus.error}
				<p class="text-destructive-text" role="alert">{m.the_phrases_couldnt_be_loaded()}</p>
			{:else}
				<Spinner.Root class="my-8 size-6 justify-self-center" />
			{/if}
			{#if livePath && isConnected.current}
				<section class="grid grid-cols-1 gap-3">
					<h3 class="text-headline">{m.in_google()}</h3>
					<PageNumbers path={livePath} />
				</section>
			{/if}
		</div>
	</FormPanel>
</div>
