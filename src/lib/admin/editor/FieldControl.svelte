<script lang="ts">
	import { Field, Input, Select, Switch, Textarea } from '@fykyby/svelte-ui';
	import type { StoredRichText } from '../../core/rich-text.js';
	import RichTextControl from '../rich-text/RichTextControl.svelte';
	import type { Field as FieldDefinition } from '../../core/fields.js';
	import { toLabel } from '../../core/labels.js';
	import type { FieldIssues } from './editor-state.svelte.js';
	import DateControl from './DateControl.svelte';
	import ListControl from './ListControl.svelte';
	import MediaControl from './MediaControl.svelte';

	interface Props {
		field: FieldDefinition;
		label: string;
		value: unknown;
		issues: FieldIssues;
		path: string;
	}

	let { field, label, value = $bindable(), issues, path }: Props = $props();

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
	/>
{:else if field.kind === 'image' || field.kind === 'file'}
	<MediaControl kind={field.kind} {label} bind:value={text.value} issues={issues[path]} />
{:else if field.kind === 'richText'}
	<RichTextControl
		{label}
		images={field.images}
		bind:value={richText.value}
		issues={issues[path]}
	/>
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
		<Field.Label>{label}</Field.Label>
		{#if field.kind === 'textarea'}
			<Textarea.Root bind:value={text.value} />
		{:else if field.kind === 'number'}
			<Input.Root type="number" step="any" bind:value={number.value} />
		{:else if field.kind === 'date' || field.kind === 'time'}
			<DateControl kind={field.kind} bind:value={text.value} />
		{:else if field.kind === 'select'}
			<Select.Root type="single" bind:value={text.value}>
				<Select.Trigger class="w-full">{toLabel(text.value)}</Select.Trigger>
				<Select.Content>
					{#each field.options as option (option)}
						<Select.Item value={option} label={toLabel(option)}>{toLabel(option)}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		{:else}
			<Input.Root
				bind:value={text.value}
				placeholder={field.kind === 'link' ? '/about or https://example.com' : undefined}
			/>
		{/if}
		<Field.Error errors={issues[path]} />
	</Field.Root>
{/if}
