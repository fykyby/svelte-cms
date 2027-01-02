<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getOptionLabel } from '../../core/labels.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { text, type Field } from '../../core/fields.js';
	import {
		createFilter,
		findConditions,
		findFilterField,
		findFilterFields,
		getFilterLabel,
		needsValue,
		type FilterCondition,
		type ListFilter
	} from '../../core/filters.js';
	import { isRelation, relation } from '../../core/relations.js';
	import { getItemSummary } from '../../remote/admin-collections.remote.js';
	import Choice from './Choice.svelte';
	import CollapsibleList from './CollapsibleList.svelte';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldControl from './FieldControl.svelte';

	interface Props {
		collection: CollectionDefinition;
		/** Edited in place. */
		filters: ListFilter[];
		/** The collection whose items the page shows, one at a time. */
		shown: CollectionDefinition | undefined;
		issues: FieldIssues;
		/** The path of a filter in `issues`. */
		pathOf: (index: number) => string;
		footer?: Snippet;
	}

	let { collection, filters = $bindable(), shown, issues, pathOf, footer }: Props = $props();

	const noun = $derived(getItemNoun(collection));
	const keys = $derived(findFilterFields(collection));

	const LABELS: Record<FilterCondition, string> = $derived({
		is: m.condition_is(),
		not: m.condition_not(),
		same: m.condition_same({ noun }),
		current: m.condition_current({ noun: shown ? getItemNoun(shown) : '' }),
		on: m.condition_on(),
		off: m.condition_off(),
		upcoming: m.condition_upcoming(),
		past: m.condition_past(),
		after: m.condition_after(),
		before: m.condition_before(),
		equals: m.condition_equals(),
		min: m.condition_min(),
		max: m.condition_max(),
		contains: m.condition_contains(),
		set: m.condition_set(),
		empty: m.condition_empty()
	});

	const getField = (path: string) => findFilterField(collection, path)?.field;

	/** What the items that filters compare with are called, by their id. */
	const titles = $derived(
		new Map(
			await Promise.all(
				filters.flatMap(({ field, value }) =>
					isRelation(getField(field)) && typeof value === 'string' && value
						? [getItemSummary(value).then((item) => [value, item?.title] as const)]
						: []
				)
			)
		)
	);

	function describeValue(field: Field | undefined, value: ListFilter['value']) {
		if (field?.kind === 'select') return getOptionLabel(field, String(value));
		if (isRelation(field)) return titles.get(String(value)) ?? '';
		return String(value ?? '');
	}

	function describe({ field: key, is, value }: ListFilter) {
		const words = [getFilterLabel(collection, key), LABELS[is].toLowerCase()];
		if (needsValue(is)) words.push(describeValue(getField(key), value).trim() || '…');
		return words.join(' ');
	}

	/** A new filter starts with the first condition of its field. */
	function start(key: string | undefined): ListFilter | undefined {
		const field = key === undefined ? undefined : getField(key);
		if (key === undefined || !field) return;
		const [condition] = findConditions(collection, key, shown);
		if (!condition) return;
		return createFilter(key, field, condition);
	}

	function add() {
		const filter = start(keys[0]);
		if (filter) filters = [...filters, filter];
	}

	/** The same object stays, as the list knows by it which filters are unfolded. */
	function change(filter: ListFilter, next: ListFilter | undefined) {
		if (!next) return;
		delete filter.value;
		Object.assign(filter, next);
	}

	function changeCondition(filter: ListFilter, field: Field, is: FilterCondition) {
		const next = createFilter(filter.field, field, is);
		// What was filled in still fits another condition of the same field.
		const keep = needsValue(is) && needsValue(filter.is);
		change(filter, keep ? { ...next, value: filter.value } : next);
	}

	/** Longer texts are also searched for a single line, and lists of items for one of them. */
	function toInput(field: Field): Field {
		if (field.kind === 'textarea') return text();
		return field.kind === 'relations' ? relation(field.collection) : field;
	}
</script>

<CollapsibleList
	label={m.filters()}
	itemLabel={m.filter()}
	bind:items={filters}
	summarize={describe}
	isWrong={(index: number) => !!issues[pathOf(index)]}
	onadd={add}
	empty={m.shows_every_that_is_live({ noun })}
	{footer}
>
	{#snippet form(filter: ListFilter, index: number)}
		{const field = $derived(getField(filter.field))}
		{#if field}
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<Choice
					label={m.field()}
					value={filter.field}
					options={keys.map((key) => ({ value: key, label: getFilterLabel(collection, key) }))}
					onchange={(key: string) => change(filter, start(key))}
				/>
				<Choice
					label={m.condition()}
					value={filter.is}
					options={findConditions(collection, filter.field, shown).map((is) => ({
						value: is,
						label: LABELS[is]
					}))}
					onchange={(is: FilterCondition) => changeCondition(filter, field, is)}
				/>
				{#if needsValue(filter.is)}
					<div class="sm:col-span-2">
						<FieldControl
							field={toInput(field)}
							label={m.value()}
							bind:value={() => filter.value, (value) => (filter.value = value)}
							{issues}
							path={pathOf(index)}
						/>
					</div>
				{/if}
			</div>
		{/if}
	{/snippet}
</CollapsibleList>
