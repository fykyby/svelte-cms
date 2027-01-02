<script lang="ts">
	import { getFieldLabel } from '../../core/labels.js';
	import type { Fields } from '../../core/fields.js';
	import FieldValue from './FieldValue.svelte';

	interface Props {
		fields: Fields;
		/** Read with the fields, so that each value fits. */
		values: Record<string, unknown>;
	}

	/** Looks like the form of an editor, for what nobody can edit. */
	let { fields, values }: Props = $props();
</script>

<div class="grid grid-cols-1 gap-6">
	{#each Object.entries(fields) as [key, field] (key)}
		<FieldValue {field} label={getFieldLabel(key, field)} value={values[key]} />
	{/each}
</div>
