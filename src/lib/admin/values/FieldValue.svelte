<script lang="ts">
	import { Field as FormField, Input, Switch, Textarea } from '@fykyby/svelte-ui';
	import type { CmsConfig } from '../../core/config.js';
	import type { Field } from '../../core/fields.js';
	import { describeColumn } from '../../core/item-lists.js';
	import { readLinkTarget } from '../../core/links.js';
	import type { StoredRichText } from '../../core/rich-text.js';
	import CollapsibleSection from '../editor/CollapsibleSection.svelte';
	import PickerField from '../editor/PickerField.svelte';
	import FieldValues from './FieldValues.svelte';
	import FileValue from './FileValue.svelte';
	import ItemValue from './ItemValue.svelte';
	import LinkValue from './LinkValue.svelte';
	import RichTextValue from './RichTextValue.svelte';

	interface Props {
		config: CmsConfig;
		field: Field;
		label: string;
		/** Read with the field, so it fits. */
		value: unknown;
	}

	/** Looks like the input for the field in an editor, but can't be changed. */
	let { config, field, label, value }: Props = $props();

	/** Inside the snippets, `value` is the snippet itself. */
	const chosen = $derived(value as string);
	/** Of a field that can point to several items. */
	const ids = $derived(field.kind === 'relations' ? (value as string[]) : []);
	const items = $derived(field.kind === 'array' ? (value as Record<string, unknown>[]) : []);
</script>

{#snippet nothing()}<p class="p-4 text-subhead text-muted-foreground">Empty</p>{/snippet}

{#if field.kind === 'array'}
	<CollapsibleSection {label} details={String(items.length)}>
		{#if items.length}
			<ol class="grid grid-cols-1 gap-2 pt-2">
				{#each items as values, index (index)}
					<li class="rounded-panel border p-4">
						<FieldValues {config} fields={field.fields} {values} />
					</li>
				{/each}
			</ol>
		{:else}
			<p class="pt-2 text-footnote text-muted-foreground">Empty</p>
		{/if}
	</CollapsibleSection>
{:else if (field.kind === 'image' || field.kind === 'file') && value}
	<FileValue {label} id={value as string} kind={field.kind} />
{:else if field.kind === 'relation' && value}
	<PickerField {label}>
		{#snippet value()}
			<div class="truncate p-4 text-subhead">
				<ItemValue collection={field.collection} id={chosen} />
			</div>
		{/snippet}
	</PickerField>
{:else if field.kind === 'relations' && ids.length}
	<PickerField {label} count={ids.length}>
		{#snippet value()}
			<!-- As high as in an editor. -->
			<ul class="grid max-h-66 grid-cols-1 gap-3 overflow-y-auto p-4 text-subhead">
				{#each ids as id (id)}
					<li class="truncate"><ItemValue collection={field.collection} {id} /></li>
				{/each}
			</ul>
		{/snippet}
	</PickerField>
{:else if field.kind === 'link' && readLinkTarget(value as string)}
	<PickerField {label}>
		{#snippet value()}
			<div class="truncate p-4 text-subhead"><LinkValue value={chosen} /></div>
		{/snippet}
	</PickerField>
{:else if ['image', 'file', 'relation', 'relations'].includes(field.kind)}
	<PickerField {label} value={nothing} />
{:else if field.kind === 'richText'}
	<div role="group" aria-label={label} class="grid grid-cols-1 gap-2">
		<span class="text-subhead font-medium">{label}</span>
		<div class="min-h-24 rounded-field glass-thin px-4 py-3">
			<RichTextValue value={value as StoredRichText} />
		</div>
	</div>
{:else if field.kind === 'bool'}
	<FormField.Root>
		<div class="flex items-center gap-3">
			<Switch.Root checked={value as boolean} disabled />
			<FormField.Label>{label}</FormField.Label>
		</div>
	</FormField.Root>
{:else}
	<FormField.Root>
		<FormField.Label>{label}</FormField.Label>
		{#if field.kind === 'textarea'}
			<Textarea.Root value={value as string} readonly />
		{:else}
			<Input.Root
				value={field.kind === 'link' ? (value as string) : describeColumn(config, field, value)}
				readonly
			/>
		{/if}
	</FormField.Root>
{/if}
