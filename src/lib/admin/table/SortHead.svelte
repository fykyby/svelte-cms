<script lang="ts" generics="Query extends ListQuery">
	import { Button, Table } from '@fykyby/svelte-ui';
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { writeListQuery, type ListQuery } from '../../core/pagination.js';
	import { nextSort, parseSort } from '../../core/sorting.js';

	interface Props {
		label: string;
		/** What the address calls the column. */
		column: string;
		query: Query;
		/** How the list is sorted until someone chooses, if that is by a column. */
		start?: string;
		/** For lists that keep more in the address than their search, page and order. */
		write?: (query: Query) => string;
		class?: string;
	}

	/** The heading of a column that the list can be sorted by. */
	let { label, column, query, start, write = writeListQuery, class: className }: Props = $props();

	const current = $derived(query.sort ?? start);
	const order = $derived.by(() => {
		const sorting = current === undefined ? undefined : parseSort(current);
		return sorting?.key === column ? sorting.order : undefined;
	});

	function sort() {
		const next = write({ ...query, page: 1, sort: nextSort(current, column) });
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(page.url.pathname + next, { replace: true, reset: false });
	}
</script>

<Table.Head aria-sort={order && (order === 'asc' ? 'ascending' : 'descending')} class={className}>
	<Button.Root
		variant="ghost"
		size="sm"
		class={[
			'-mx-2.5 h-7 px-2.5 text-caption font-medium hover:text-foreground',
			!order && 'text-muted-foreground'
		]}
		title={m.sort_by({ label })}
		onclick={sort}
	>
		{label}
		{#if order === 'asc'}
			<ArrowUpIcon />
		{:else if order === 'desc'}
			<ArrowDownIcon />
		{:else}
			<ArrowUpDownIcon class="opacity-50" />
		{/if}
	</Button.Root>
</Table.Head>
