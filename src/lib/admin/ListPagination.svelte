<script lang="ts">
	import { Pagination } from '@fykyby/svelte-ui';
	import { PER_PAGE, writeListQuery, type ListQuery, type Paginated } from '../core/pagination.js';

	interface Props {
		list: Paginated<unknown>;
		/** For lists that keep what they show in the address. */
		query?: ListQuery;
		/** What goes after the path for a page. For lists that keep more than that in the address. */
		write?: (page: number) => string;
		/** For lists whose page isn't in the address. */
		onchange?: (page: number) => void;
	}

	/** Goes through the pages of a list. Hidden if everything fits on one. */
	let {
		list,
		query = { search: '', page: 1 },
		write = (page) => writeListQuery({ ...query, page }),
		onchange
	}: Props = $props();
</script>

<!-- The page only changes with the list. If the component changed it on a click, its links would
     lead somewhere else before the browser follows them. -->
{#if list.total > PER_PAGE}
	<Pagination.Root
		count={list.total}
		perPage={PER_PAGE}
		bind:page={() => list.page, (page) => onchange?.(page)}
		href={onchange ? undefined : (page: number) => write(page) || '?'}
	/>
{/if}
