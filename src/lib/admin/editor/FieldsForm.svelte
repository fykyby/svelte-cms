<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { getFieldLabel, getLabel } from '../../core/labels.js';
	import { findCollection, getPublicCollections, type CmsConfig } from '../../core/config.js';
	import {
		connectList,
		findSources,
		isListConnection,
		type Connections
	} from '../../core/connections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import type { ArrayField, Field, Fields } from '../../core/fields.js';
	import ConnectableField from './ConnectableField.svelte';
	import ConnectedList from './ConnectedList.svelte';
	import ConnectMenu from './ConnectMenu.svelte';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldControl from './FieldControl.svelte';

	interface Props {
		fields: Fields;
		/** Edited in place. */
		values: Record<string, unknown>;
		issues: FieldIssues;
		/** Path of these fields in `issues`, such as `buttons.0.`. */
		prefix?: string;
		/** Lets the fields be connected to collections. */
		config?: CmsConfig;
		/** The one whose items the page shows. Without it, only lists can be connected. */
		collection?: CollectionDefinition;
		/** Which fields are connected, and to what. */
		connections?: Connections;
		/** Puts two short fields next to each other. */
		pairs?: boolean;
	}

	/** Fields that fit in half of a dialog. */
	const SHORT: Field['kind'][] = ['text', 'number', 'select', 'bool', 'date', 'time'];

	let {
		fields,
		values = $bindable(),
		issues,
		prefix = '',
		config,
		collection,
		connections = $bindable({}),
		pairs = false
	}: Props = $props();

	function connect(key: string, connection: Connections[string] | undefined) {
		const others = Object.entries(connections).filter(([connected]) => connected !== key);
		connections = Object.fromEntries(connection ? [...others, [key, connection]] : others);
	}

	function fill(key: string, field: ArrayField, name: string) {
		const collection = config && findCollection(config, name);
		if (collection) connect(key, connectList(config, field, collection));
	}
</script>

<div class={['grid grid-cols-1 gap-6', pairs && 'sm:grid-cols-2']}>
	{#each Object.entries(fields) as [key, field] (key)}
		{const label = $derived(getFieldLabel(key, field))}
		{const path = $derived(prefix + key)}
		{const connection = $derived(connections[key])}
		{const list = $derived(connection && isListConnection(connection) ? connection : undefined)}
		{const source = $derived(connection && !isListConnection(connection) ? connection : undefined)}
		{const filledWith = $derived(config && list && findCollection(config, list.collection))}
		{const sources = $derived(config && collection ? findSources(config, field, collection) : [])}

		{#snippet listActions()}
			{#if field.kind === 'array' && config && getPublicCollections(config).length}
				<ConnectMenu
					{label}
					heading={m.fill_with()}
					options={getPublicCollections(config).map((source) => ({
						value: source.name,
						label: getLabel(source)
					}))}
					onselect={(name: string) => fill(key, field, name)}
				/>
			{/if}
		{/snippet}
		{#snippet control()}
			<FieldControl {field} {label} bind:value={values[key]} {issues} {path} {listActions} />
		{/snippet}

		<div class={!pairs ? 'contents' : SHORT.includes(field.kind) ? '' : 'sm:col-span-2'}>
			{#if config && field.kind === 'array' && list && filledWith}
				<ConnectedList
					{config}
					{field}
					{label}
					collection={filledWith}
					bind:connection={() => list, (connection) => connect(key, connection)}
					shown={collection}
					{issues}
					{path}
					ondisconnect={() => connect(key, undefined)}
				/>
			{:else if config && collection && sources.length}
				<ConnectableField
					{config}
					{field}
					{label}
					{collection}
					{sources}
					connection={source}
					onchange={(connection: Connections[string] | undefined) => connect(key, connection)}
				>
					{@render control()}
				</ConnectableField>
			{:else}
				{@render control()}
			{/if}
		</div>
	{/each}
</div>
