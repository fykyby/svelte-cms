<script lang="ts">
	import type { CmsConfig } from '../../core/config.js';
	import type { Fields } from '../../core/fields.js';
	import { toLabel } from '../../core/labels.js';
	import FieldValue from './FieldValue.svelte';

	interface Props {
		config: CmsConfig;
		fields: Fields;
		/** Read with the fields, so that each value fits. */
		values: Record<string, unknown>;
	}

	/** Looks like the form of an editor, for what nobody can edit. */
	let { config, fields, values }: Props = $props();
</script>

<div class="grid grid-cols-1 gap-6">
	{#each Object.entries(fields) as [key, field] (key)}
		<FieldValue {config} {field} label={field.label ?? toLabel(key)} value={values[key]} />
	{/each}
</div>
