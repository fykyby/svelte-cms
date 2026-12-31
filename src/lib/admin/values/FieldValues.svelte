<script lang="ts">
	import { DescriptionList } from '@fykyby/svelte-ui';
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

	/** Shows what is saved, for what nobody can edit. */
	let { config, fields, values }: Props = $props();
</script>

<DescriptionList.Root>
	{#each Object.entries(fields) as [key, field] (key)}
		<DescriptionList.Item term={field.label ?? toLabel(key)}>
			<FieldValue {config} {field} value={values[key]} />
		</DescriptionList.Item>
	{/each}
</DescriptionList.Root>
