<script lang="ts">
	import { Pagination } from '@fykyby/svelte-ui';
	import { PER_PAGE, writeListQuery, type Paginated } from '../core/pagination.js';

	interface Props {
		list: Paginated<unknown>;
		/** For lists whose page and search are in the address. */
		search?: string;
		/** For lists whose page isn't in the address. */
		onchange?: (page: number) => void;
	}

	/** Goes through the pages of a list. Hidden if everything fits on one. */
	let { list, search = '', onchange }: Props = $props();
</script>

<!-- The page only changes with the list. If the component changed it on a click, its links would
     lead somewhere else before the browser follows them. -->
{#if list.total > PER_PAGE}
	<Pagination.Root
		count={list.total}
		perPage={PER_PAGE}
		bind:page={() => list.page, (page) => onchange?.(page)}
		href={onchange ? undefined : (page: number) => writeListQuery({ search, page }) || '?'}
	/>
{/if}
