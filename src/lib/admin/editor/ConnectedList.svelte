<script lang="ts">
	import { Button, Field, Input, Link, Switch } from '@fykyby/svelte-ui';
	import UnlinkIcon from '@lucide/svelte/icons/unlink-2';
	import type { CmsConfig } from '../../core/config.js';
	import {
		filterPath,
		type FieldConnection,
		type FixedValue,
		type ListConnection
	} from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { ArrayField } from '../../core/fields.js';
	import { toLabel } from '../../core/labels.js';
	import { collectionPath } from '../../core/paths.js';
	import { findSortFields, getOrderLabels, getSourceLabel } from '../../core/sources.js';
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

	const noun = $derived(collection.itemLabel.toLowerCase());
	/** Whether the item that the page shows can be in the list. */
	const hasCurrent = $derived(shown?.name === collection.name);

	const orderLabels = $derived(getOrderLabels(collection, connection.orderBy));

	const inputs = $derived(
		Object.entries(field.fields)
			.map(([key, input]) => ({
				key,
				input,
				label: input.label ?? toLabel(key)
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
				Filled with what is live in <Link.Root href={collectionPath(collection.name)}>
					{collection.label}
				</Link.Root>
			</p>
		</div>
		<Button.Root
			variant="outline"
			size="sm"
			aria-label="Disconnect {label}"
			onclick={() => ondisconnect()}
		>
			<UnlinkIcon data-icon="inline-start" /> Disconnect
		</Button.Root>
	</div>

	<div class="divide-y rounded-panel border">
		<div class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
			<Choice
				label="Sort by"
				value={connection.orderBy}
				options={[
					{ value: undefined, label: getSourceLabel(collection, 'publishedAt') },
					...findSortFields(collection).map((key) => ({
						value: key,
						label: getSourceLabel(collection, key)
					}))
				]}
				onchange={(orderBy: string | undefined) => change({ orderBy })}
			/>
			<Choice
				label="Order"
				value={connection.order}
				options={[
					{ value: 'desc', label: orderLabels.desc },
					{ value: 'asc', label: orderLabels.asc }
				]}
				onchange={(order: 'asc' | 'desc') => change({ order })}
			/>
			<Field.Root>
				<Field.Label>
					{field.paginate && !connection.singlePage ? 'On each page' : 'At most'}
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
						<Field.Label>Split into pages</Field.Label>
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
				<CollapsibleSection label="For visitors">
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
				label="Content"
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
			<Field.Label>Leave out this {noun}</Field.Label>
		</div>
	</Field.Root>
{/snippet}
