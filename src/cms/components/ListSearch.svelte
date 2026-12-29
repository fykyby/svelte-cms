<script lang="ts">
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, InputGroup } from '@fykyby/svelte-ui';
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import { onDestroy, untrack } from 'svelte';
	import { listHref } from '#lib/index.ts';

	interface Props {
		/** What the list is searched for now. */
		value: string;
		class?: string;
	}

	/** Searches a list while someone types. Without JavaScript, it is a form that Enter sends. */
	let { value, class: className }: Props = $props();

	/** How long to wait for the next letter. */
	const DELAY = 300;

	// Typing changes it, and so do links, below.
	let text = $state(untrack(() => value));
	/** What was last searched for. Its results may still be on their way. */
	let requested = untrack(() => value);
	let timer: ReturnType<typeof setTimeout> | undefined;

	/** The other choices, which a form would otherwise drop from the address. */
	const kept = $derived(
		[...page.url.searchParams].filter(([name]) => name !== 'search' && name !== 'page')
	);

	function search() {
		clearTimeout(timer);
		const next = text.trim();
		if (next === requested) return;
		requested = next;
		// Back leads to the list as it was before the search, not to each letter of it.
		const replace = page.url.searchParams.has('search');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- an address of this page
		void goto(listHref({ search: next }), { reset: false, replace });
	}

	function searchSoon() {
		clearTimeout(timer);
		timer = setTimeout(search, DELAY);
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		search();
	}

	// Links and the Back button can change the search, too. Searching must not change the text: by
	// the time its results are there, someone can have typed more.
	beforeNavigate(({ type }) => {
		if (type === 'link' || type === 'popstate') clearTimeout(timer);
	});
	afterNavigate(({ type, to }) => {
		if (!to || (type !== 'link' && type !== 'popstate')) return;
		text = requested = to.url.searchParams.get('search')?.trim() ?? '';
	});
	onDestroy(() => clearTimeout(timer));
</script>

<form
	method="get"
	action={page.url.pathname}
	role="search"
	class={className}
	onsubmit={submit}
	data-sveltekit-reset="false"
>
	{#each kept as [name, value], index (index)}
		<input type="hidden" {name} {value} />
	{/each}
	<InputGroup.Root>
		<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
		<!-- The browser's own button to clear it looks different in each of them. -->
		<InputGroup.Input
			type="search"
			name="search"
			bind:value={text}
			oninput={searchSoon}
			placeholder="Search"
			aria-label="Search"
			enterkeyhint="search"
			class="[&::-webkit-search-cancel-button]:hidden"
		/>
		{#if text}
			<Button.Root
				href={listHref({ search: undefined })}
				variant="ghost"
				size="icon-sm"
				aria-label="Clear search"
				class="mr-1"
			>
				<XIcon />
			</Button.Root>
		{/if}
	</InputGroup.Root>
</form>
