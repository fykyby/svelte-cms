<script lang="ts">
	import { Alert, Field, Select } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { CmsConfig } from '../../core/config.js';
	import type { PageSettings } from '../../core/page-settings.js';
	import type { createPage } from '../../remote/admin-pages.remote.js';
	import FormField from '../FormField.svelte';

	interface Props {
		fields: Pick<(typeof createPage)['fields'], 'title' | 'path' | 'layout' | 'issues'>;
		config: CmsConfig;
		page?: PageSettings;
	}

	let { fields, config, page }: Props = $props();

	const layouts = $derived(
		config.layouts.map(({ definition: { name, label } }) => ({ value: name, label }))
	);
	let layout = $state(untrack(() => page?.layout ?? layouts[0]?.value ?? ''));
</script>

{#each fields.issues() ?? [] as { message } (message)}
	<Alert.Root variant="destructive" role="alert"><Alert.Title>{message}</Alert.Title></Alert.Root>
{/each}

<FormField label="Title" {...fields.title.as('text', page?.title)} issues={fields.title.issues()} />
<FormField
	label="Path"
	description={page
		? 'A new path works right away. The old one stops working.'
		: 'Such as /about, or / for the home page.'}
	{...fields.path.as('text', page?.path)}
	issues={fields.path.issues()}
/>
<Field.Root>
	<Field.Label>Layout</Field.Label>
	<Select.Root type="single" name={fields.layout.as('text').name} bind:value={layout}>
		<Select.Trigger class="w-full">
			{layouts.find(({ value }) => value === layout)?.label ?? 'Choose a layout'}
		</Select.Trigger>
		<Select.Content>
			{#each layouts as { value, label } (value)}
				<Select.Item {value} {label}>{label}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<Field.Error errors={fields.layout.issues()?.map(({ message }) => message)} />
</Field.Root>
