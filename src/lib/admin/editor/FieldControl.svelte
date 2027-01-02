<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Field, Input, Link, Select, Switch, Textarea } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getLabel, getOptionLabel } from '../../core/labels.js';
	import type { StoredRichText } from '../../core/rich-text.js';
	import RelationControl from '../collections/RelationControl.svelte';
	import RelationsControl from '../collections/RelationsControl.svelte';
	import LinkControl from '../links/LinkControl.svelte';
	import RichTextControl from '../rich-text/RichTextControl.svelte';
	import type { Field as FieldDefinition } from '../../core/fields.js';
	import { collectionPath } from '../../core/paths.js';
	import type { FieldIssues } from './editor-state.svelte.js';
	import DateControl from './DateControl.svelte';
	import ListControl from './ListControl.svelte';
	import MediaControl from './MediaControl.svelte';

	interface Props {
		field: FieldDefinition;
		label: string;
		/** Only for screen readers, when something else already says what it is. */
		hideLabel?: boolean;
		value: unknown;
		issues: FieldIssues;
		path: string;
		/** Buttons next to those of a list. */
		listActions?: Snippet;
	}

	let {
		field,
		label,
		hideLabel = false,
		value = $bindable(),
		issues,
		path,
		listActions
	}: Props = $props();

	// The editor reads its data with the fields, so a value always fits the kind of its field.
	const text = {
		get value() {
			return value as string;
		},
		set value(next) {
			value = next;
		}
	};
	const bool = {
		get value() {
			return value as boolean;
		},
		set value(next) {
			value = next;
		}
	};
	const number = {
		get value() {
			return value as number | null;
		},
		set value(next) {
			// The input can also give undefined when it is emptied, which would be missing in the JSON.
			value = next ?? null;
		}
	};
	const richText = {
		get value() {
			return value as StoredRichText;
		},
		set value(next) {
			value = next;
		}
	};
	const ids = {
		get value() {
			return value as string[];
		},
		set value(next) {
			value = next;
		}
	};
	const list = {
		get items() {
			return value as Record<string, unknown>[];
		},
		set items(next) {
			value = next;
		}
	};
</script>

{#if field.kind === 'array'}
	<ListControl
		fields={field.fields}
		max={field.max}
		{label}
		bind:items={list.items}
		{issues}
		{path}
		actions={listActions}
	/>
{:else if field.kind === 'image' || field.kind === 'file'}
	<MediaControl
		kind={field.kind}
		{label}
		{hideLabel}
		bind:value={text.value}
		issues={issues[path]}
	/>
{:else if field.kind === 'link'}
	<LinkControl {label} {hideLabel} bind:value={text.value} issues={issues[path]} />
{:else if field.kind === 'relation'}
	<RelationControl
		{field}
		{label}
		{hideLabel}
		bind:value={text.value}
		issues={issues[path]}
		{path}
	/>
{:else if field.kind === 'relations'}
	<RelationsControl {field} {label} bind:value={ids.value} issues={issues[path]} {path} />
{:else if field.kind === 'richText'}
	<RichTextControl
		{label}
		{hideLabel}
		images={field.images}
		bind:value={richText.value}
		issues={issues[path]}
	/>
{:else if field.kind === 'items'}
	<div class="grid gap-2">
		<p class="text-subhead font-medium">{label}</p>
		<p class="text-subhead text-muted-foreground">
			{m.shows_what_is_live_in()}
			<Link.Root href={collectionPath(field.collection.name)}>
				{getLabel(field.collection)}
			</Link.Root>, {field.paginated
				? m.number_on_each_page({ count: field.perPage })
				: m.at_most_number({ count: field.perPage })}.
		</p>
	</div>
{:else if field.kind === 'bool'}
	<Field.Root>
		<div class="flex items-center gap-3">
			<Switch.Root bind:checked={bool.value} />
			<Field.Label>{label}</Field.Label>
		</div>
		<Field.Error errors={issues[path]} />
	</Field.Root>
{:else}
	<Field.Root>
		<Field.Label class={hideLabel ? 'sr-only' : undefined}>{label}</Field.Label>
		{#if field.kind === 'textarea'}
			<Textarea.Root bind:value={text.value} />
		{:else if field.kind === 'number'}
			<Input.Root type="number" step="any" bind:value={number.value} />
		{:else if field.kind === 'date' || field.kind === 'time'}
			<DateControl kind={field.kind} bind:value={text.value} />
		{:else if field.kind === 'select'}
			<Select.Root type="single" bind:value={text.value}>
				<Select.Trigger class="w-full">{getOptionLabel(field, text.value)}</Select.Trigger>
				<Select.Content>
					{#each field.options as option (option)}
						<Select.Item value={option} label={getOptionLabel(field, option)}>
							{getOptionLabel(field, option)}
						</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		{:else}
			<Input.Root bind:value={text.value} />
		{/if}
		<Field.Error errors={issues[path]} />
	</Field.Root>
{/if}
