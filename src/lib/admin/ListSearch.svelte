<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { readListQuery, writeListQuery } from '../core/pagination.js';
	import SearchInput from './SearchInput.svelte';

	/** Searches a list that keeps its search in the address. */
	let { label }: { label: string } = $props();

	let text = $state(readListQuery(page.url).search);

	async function search(search: string) {
		if (search === readListQuery(page.url).search) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		await goto(page.url.pathname + writeListQuery({ search, page: 1 }), {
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
