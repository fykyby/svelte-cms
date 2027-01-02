<script lang="ts">
	import { Field, Select } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getPublicCollections, type CmsConfig } from '../../core/config.js';
	import { getLabel } from '../../core/labels.js';
	import type { createPage } from '../../remote/admin-pages.remote.js';

	interface Props {
		field: (typeof createPage)['fields']['collection'];
		config: CmsConfig;
		/** Null for a normal page. */
		collection: string | null;
	}

	/** Chooses between a normal page and one that shows the items of a collection. */
	let { field, config, collection = $bindable() }: Props = $props();

	const NONE = { value: 'page', label: m.one_page() };
	// Prefixed, so that no collection can have the same value as a normal page.
	const options = $derived([
		NONE,
		...getPublicCollections(config).map((definition) => ({
			value: `collection:${definition.name}`,
			label: m.a_page_for_every_item_of({ label: getLabel(definition) })
		}))
	]);

	const selected = {
		get value() {
			return collection === null ? NONE.value : `collection:${collection}`;
		},
		set value(value) {
			collection = value === NONE.value ? null : value.slice('collection:'.length);
		}
	};
</script>

<input {...field.as('hidden', collection ?? '')} />
<Field.Root>
	<Field.Label>{m.kind()}</Field.Label>
	<Select.Root type="single" bind:value={selected.value}>
		<Select.Trigger class="w-full">
			{options.find(({ value }) => value === selected.value)?.label}
		</Select.Trigger>
		<Select.Content>
			{#each options as { value, label } (value)}
				<Select.Item {value} {label}>{label}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Error errors={field.issues()?.map(({ message }) => message)} />
</Field.Root>
