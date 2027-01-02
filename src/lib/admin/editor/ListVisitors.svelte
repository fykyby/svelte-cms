<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { getSourceLabel } from '../../core/sources.js';
	import {
		findVisitorFilters,
		findVisitorSearches,
		findVisitorSorts,
		getSortLabel,
		type VisitorOptions
	} from '../../core/visitors.js';
	import MultiChoice from './MultiChoice.svelte';

	interface Props {
		collection: CollectionDefinition;
		options: VisitorOptions | undefined;
		onchange: (options: VisitorOptions | undefined) => void;
	}

	/** What visitors of the page can choose in a list. */
	let { collection, options, onchange }: Props = $props();

	const { filters, sort, search } = $derived(options ?? { filters: [], sort: [], search: [] });

	const toOptions = (keys: string[]) =>
		keys.map((key) => ({ value: key, label: getSourceLabel(collection, key) }));

	function change(changes: Partial<VisitorOptions>) {
		const next = { filters, sort, search, ...changes };
		onchange(Object.values(next).some(({ length }) => length) ? next : undefined);
	}
</script>

<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
	<MultiChoice
		label={m.filter_by()}
		value={filters}
		options={toOptions(findVisitorFilters(collection))}
		onchange={(filters: string[]) => change({ filters })}
	/>
	<MultiChoice
		label={m.sort_by_visitors()}
		value={sort}
		options={findVisitorSorts(collection).map((sort) => ({
			value: sort,
			label: getSortLabel(collection, sort)
		}))}
		onchange={(sort: string[]) => change({ sort })}
	/>
	<MultiChoice
		label={m.search_in()}
		value={search}
		options={toOptions(findVisitorSearches(collection))}
		onchange={(search: string[]) => change({ search })}
	/>
</div>
