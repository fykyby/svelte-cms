<script lang="ts">
	import type { Snippet } from 'svelte';
	import { readFields, summarize, type Fields } from '../../core/fields.js';
	import CollapsibleList from './CollapsibleList.svelte';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldsForm from './FieldsForm.svelte';

	interface Props {
		fields: Fields;
		/** The most items there can be. */
		max?: number;
		label: string;
		/** Edited in place. */
		items: Record<string, unknown>[];
		issues: FieldIssues;
		path: string;
		/** More buttons, before the one to add an item. */
		actions?: Snippet;
	}

	let { fields, max, label, items = $bindable(), issues, path, actions }: Props = $props();

	const isWrong = (index: number) =>
		Object.keys(issues).some((key) => key.startsWith(`${path}.${index}.`));
</script>

<CollapsibleList
	{label}
	bind:items
	{max}
	summarize={(item: Record<string, unknown>) => summarize(fields, item)}
	{isWrong}
	errors={issues[path]}
	onadd={() => items.push(readFields(fields, {}))}
	{actions}
>
	{#snippet form(item: Record<string, unknown>, index: number)}
		<FieldsForm
			{fields}
			bind:values={() => item, (next) => (items[index] = next)}
			{issues}
			prefix="{path}.{index}."
		/>
	{/snippet}
</CollapsibleList>
