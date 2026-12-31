<script lang="ts">
	import type { CmsConfig } from '../../core/config.js';
	import type { Field } from '../../core/fields.js';
	import { describeColumn } from '../../core/item-lists.js';
	import { hasContent, type StoredRichText } from '../../core/rich-text.js';
	import FieldValues from './FieldValues.svelte';
	import FileValue from './FileValue.svelte';
	import ItemValue from './ItemValue.svelte';
	import LinkValue from './LinkValue.svelte';
	import RichTextValue from './RichTextValue.svelte';

	interface Props {
		config: CmsConfig;
		field: Field;
		/** Read with the field, so it fits. */
		value: unknown;
	}

	let { config, field, value }: Props = $props();

	const isEmpty = $derived(
		field.kind === 'richText'
			? !hasContent(value as StoredRichText)
			: value === null || value === '' || (Array.isArray(value) && !value.length)
	);
</script>

{#if isEmpty}
	<span class="text-muted-foreground">Empty</span>
{:else if field.kind === 'textarea'}
	<p class="whitespace-pre-line">{value}</p>
{:else if field.kind === 'link'}
	<LinkValue value={value as string} />
{:else if field.kind === 'image' || field.kind === 'file'}
	<FileValue id={value as string} kind={field.kind} />
{:else if field.kind === 'relation'}
	<ItemValue collection={field.collection} id={value as string} />
{:else if field.kind === 'relations'}
	<ul class="grid grid-cols-1 gap-1.5">
		{#each value as string[] as id (id)}
			<li><ItemValue collection={field.collection} {id} /></li>
		{/each}
	</ul>
{:else if field.kind === 'richText'}
	<RichTextValue value={value as StoredRichText} />
{:else if field.kind === 'array'}
	<ol class="grid grid-cols-1 gap-6">
		{#each value as Record<string, unknown>[] as values, index (index)}
			<li class="rounded-item border p-4">
				<FieldValues {config} fields={field.fields} {values} />
			</li>
		{/each}
	</ol>
{:else}
	{describeColumn(config, field, value)}
{/if}
