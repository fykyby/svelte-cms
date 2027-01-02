<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getOptionLabel } from '../../core/labels.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import {
		findListFilters,
		NONE,
		STATUS_LABELS,
		type ItemListQuery,
		type ListFilterField
	} from '../../core/item-lists.js';
	import { isRelation } from '../../core/relations.js';
	import FilterMenu from '../FilterMenu.svelte';
	import RelationFilter from './RelationFilter.svelte';

	interface Props {
		collection: CollectionDefinition;
		query: ItemListQuery;
		onchange: (changes: Pick<ItemListQuery, 'status' | 'filters'>) => void;
	}

	/** One menu for each thing that a list of items can be filtered by. */
	let { collection, query, onchange }: Props = $props();

	const status = $derived(query.status);
	const filters = $derived(query.filters);
	const isFiltered = $derived(status !== undefined || Object.keys(filters).length > 0);

	function setFilter(path: string, value: string | undefined) {
		const others = Object.entries(filters).filter(([other]) => other !== path);
		const next: [string, string][] = value === undefined ? others : [...others, [path, value]];
		onchange({ status, filters: Object.fromEntries(next) });
	}

	function getOptions(field: ListFilterField['field']): { value: string; label: string }[] {
		if (field.kind === 'select') {
			return field.options.map((option) => ({
				value: option,
				label: getOptionLabel(field, option)
			}));
		}
		return [
			{ value: 'true', label: m.yes() },
			{ value: 'false', label: m.no() }
		];
	}
</script>

{#if !collection.private}
	<FilterMenu
		label={m.status()}
		value={status}
		options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label: label() }))}
		onchange={(value: string | undefined) =>
			onchange({ status: value as ItemListQuery['status'], filters })}
	/>
{/if}
{#each findListFilters(collection) as { path, label, field } (path)}
	{#if isRelation(field)}
		<RelationFilter
			{label}
			collection={field.collection}
			none={path.includes('.') ? undefined : NONE}
			value={filters[path]}
			onchange={(value: string | undefined) => setFilter(path, value)}
		/>
	{:else}
		<FilterMenu
			{label}
			value={filters[path]}
			options={getOptions(field)}
			onchange={(value: string | undefined) => setFilter(path, value)}
		/>
	{/if}
{/each}
{#if isFiltered}
	<Button.Root
		variant="ghost"
		size="sm"
		onclick={() => onchange({ status: undefined, filters: {} })}
	>
		{m.clear_filters()}
	</Button.Root>
{/if}
