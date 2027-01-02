<script lang="ts">
	import { Button, Field, Input, Link, Switch } from '@fykyby/svelte-ui';
	import UnlinkIcon from '@lucide/svelte/icons/unlink-2';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getFieldLabel, getLabel } from '../../core/labels.js';
	import type { CmsConfig } from '../../core/config.js';
	import {
		filterPath,
		type FieldConnection,
		type FixedValue,
		type ListConnection
	} from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { ArrayField } from '../../core/fields.js';
	import { collectionPath } from '../../core/paths.js';
	import { findSortKeys, getOrderLabels, getSourceLabel } from '../../core/sources.js';
	import type { VisitorOptions } from '../../core/visitors.js';
	import Choice from './Choice.svelte';
	import CollapsibleSection from './CollapsibleSection.svelte';
	import type { FieldIssues } from './editor-state.svelte.js';
	import ListFilters from './ListFilters.svelte';
	import ListInput from './ListInput.svelte';
	import ListVisitors from './ListVisitors.svelte';

	interface Props {
		config: CmsConfig;
		field: ArrayField;
		label: string;
		collection: CollectionDefinition;
		/** Edited in place. */
		connection: ListConnection;
		/** The collection whose items the page shows, one at a time. */
		shown: CollectionDefinition | undefined;
		issues: FieldIssues;
		path: string;
		/** Goes back to typing the items. */
		ondisconnect: () => void;
	}

	/** A list of a block that is filled with the items of a collection. */
	let {
		config,
		field,
		label,
		collection,
		connection = $bindable(),
		shown,
		issues,
		path,
		ondisconnect
	}: Props = $props();

	const noun = $derived(getItemNoun(collection));
	/** Whether the item that the page shows can be in the list. */
	const hasCurrent = $derived(shown?.name === collection.name);

	const orderLabels = $derived(getOrderLabels(collection, connection.orderBy));

	const inputs = $derived(
		Object.entries(field.fields)
			.map(([key, input]) => ({
				key,
				input,
				label: getFieldLabel(key, input)
			}))
			.filter(({ input }) => input.kind !== 'items')
	);

	function change(changes: Partial<ListConnection>) {
		connection = { ...connection, ...changes };
	}

	function connect(key: string, source: FieldConnection | FixedValue | undefined) {
		const others = Object.entries(connection.fields).filter(([connected]) => connected !== key);
		change({ fields: Object.fromEntries(source ? [...others, [key, source]] : others) });
	}

	const limits = $derived({ min: 1, max: Math.min(field.max ?? 100, 100) });

	/** An empty or impossible number keeps the last one that works. */
	function setLimit(value: number | null | undefined) {
		if (value && Number.isInteger(value) && value >= limits.min && value <= limits.max) {
			change({ limit: value });
		}
	}
</script>

<div role="group" aria-label={label} class="grid grid-cols-1 gap-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="grid min-w-0 gap-1">
			<span class="text-subhead font-medium">{label}</span>
			<p class="text-subhead text-muted-foreground">
				{m.filled_with_what_is_live_in()}
				<Link.Root href={collectionPath(collection.name)}>
					{getLabel(collection)}
				</Link.Root>
			</p>
		</div>
		<Button.Root
			variant="outline"
			size="sm"
			aria-label={m.disconnect({ label })}
			onclick={() => ondisconnect()}
		>
			<UnlinkIcon data-icon="inline-start" />
			{m.disconnect_field()}
		</Button.Root>
	</div>

	<div class="divide-y rounded-panel border">
		<div class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
			<Choice
				label={m.sort_by_label()}
				value={connection.orderBy}
				options={[
					{ value: undefined, label: getSourceLabel(collection, 'createdAt') },
					...findSortKeys(collection).map((key) => ({
						value: key,
						label: getSourceLabel(collection, key)
					}))
				]}
				onchange={(orderBy: string | undefined) => change({ orderBy })}
			/>
			<Choice
				label={m.order()}
				value={connection.order}
				options={[
					{ value: 'desc', label: orderLabels.desc },
					{ value: 'asc', label: orderLabels.asc }
				]}
				onchange={(order: 'asc' | 'desc') => change({ order })}
			/>
			<Field.Root>
				<Field.Label>
					{field.paginate && !connection.singlePage ? m.on_each_page() : m.at_most()}
				</Field.Label>
				<Input.Root
					type="number"
					step={1}
					{...limits}
					bind:value={() => connection.limit, setLimit}
				/>
			</Field.Root>
			{#if field.paginate}
				<Field.Root class="sm:col-span-3">
					<div class="flex items-center gap-3">
						<Switch.Root
							bind:checked={
								() => !connection.singlePage,
								(checked) => change({ singlePage: checked ? undefined : true })
							}
						/>
						<Field.Label>{m.split_into_pages()}</Field.Label>
					</div>
				</Field.Root>
			{/if}
		</div>

		<div class="px-4 py-3">
			<ListFilters
				{collection}
				bind:filters={() => connection.filters ?? [], (filters) => change({ filters })}
				{shown}
				{issues}
				pathOf={(index: number) => filterPath(path, index)}
				footer={hasCurrent ? leaveOut : undefined}
			/>
		</div>

		{#if field.paginate}
			<div class="px-4 py-3">
				<CollapsibleSection label={m.for_visitors()}>
					<div class="pt-2 pb-1">
						<ListVisitors
							{collection}
							options={connection.visitors}
							onchange={(visitors: VisitorOptions | undefined) => change({ visitors })}
						/>
					</div>
				</CollapsibleSection>
			</div>
		{/if}

		<div class="px-4 py-3">
			<CollapsibleSection
				label={m.content()}
				wrong={Object.keys(issues).some((key) => key.startsWith(`${path}.`))}
			>
				<div class="grid grid-cols-1 gap-5 pt-2 pb-1">
					{#each inputs as { key, input, label } (key)}
						<ListInput
							{config}
							field={input}
							{label}
							{collection}
							connection={connection.fields[key]}
							onchange={(source: FieldConnection | FixedValue | undefined) => connect(key, source)}
							{issues}
							path="{path}.{key}"
						/>
					{/each}
				</div>
			</CollapsibleSection>
		</div>
	</div>
</div>

{#snippet leaveOut()}
	<Field.Root class="pt-3 pb-1">
		<div class="flex items-center gap-3">
			<Switch.Root
				bind:checked={
					() => !!connection.excludeCurrent,
					(checked) => change({ excludeCurrent: checked || undefined })
				}
			/>
			<Field.Label>{m.leave_out_this_item({ noun })}</Field.Label>
		</div>
	</Field.Root>
{/snippet}
