<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { readListQuery, writeListQuery } from '../core/pagination.js';
	import SearchInput from './SearchInput.svelte';

	interface Props {
		label: string;
		/** What goes after the path for a search. For lists that keep more than that in the address. */
		write?: (search: string) => string;
	}

	/** Searches a list that keeps its search in the address. */
	let {
		label,
		write = (search) => writeListQuery({ ...readListQuery(page.url), search, page: 1 })
	}: Props = $props();

	let text = $state(readListQuery(page.url).search);

	async function search(search: string) {
		if (search === readListQuery(page.url).search) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		await goto(page.url.pathname + write(search), {
			replace: true,
			reset: false
		});
	}

	// Links and the Back button can change the search, too. Searching must not: by the time its
	// results are there, someone can have typed more.
	afterNavigate(({ type, to }) => {
		if (to && (type === 'link' || type === 'popstate')) text = readListQuery(to.url).search;
	});
</script>

<SearchInput {label} bind:text onsearch={search} />
