<script lang="ts">
	import type { Fields } from '../../core/fields.js';
	import { toLabel } from '../../core/labels.js';
	import type { FieldIssues } from './editor-state.svelte.js';
	import FieldControl from './FieldControl.svelte';

	interface Props {
		fields: Fields;
		/** Edited in place. */
		values: Record<string, unknown>;
		issues: FieldIssues;
		/** Path of these fields in `issues`, such as `buttons.0.`. */
		prefix?: string;
	}

	let { fields, values = $bindable(), issues, prefix = '' }: Props = $props();
</script>

<div class="grid gap-6">
	{#each Object.entries(fields) as [key, field] (key)}
		<FieldControl
			{field}
			label={field.label ?? toLabel(key)}
			bind:value={values[key]}
			{issues}
			path={prefix + key}
		/>
	{/each}
</div>
