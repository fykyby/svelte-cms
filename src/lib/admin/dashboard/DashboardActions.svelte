<script lang="ts">
	import { Button, DropdownMenu } from '@fykyby/svelte-ui';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { m } from '../../paraglide/messages.js';
	import { getItemLabel } from '../../core/labels.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { getAccess } from '../access.js';
	import CreateItemDialog from '../collections/CreateItemDialog.svelte';
	import { getConfig } from '../config-context.js';
	import CreatePageDialog from '../pages/CreatePageDialog.svelte';
	import Toolbar from '../Toolbar.svelte';

	const config = getConfig();
	const access = getAccess();
	/** Nobody can add to the others here, or not with this role. */
	const collections = $derived(
		(config.collections ?? []).filter(
			(collection) => !collection.readOnly && access.canUseItems(collection, 'edit')
		)
	);

	let dialog = $state.raw<
		{ type: 'page' } | { type: 'item'; collection: CollectionDefinition } | undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	{#if access.can('pages.edit')}
		<Button.Root onclick={() => (dialog = { type: 'page' })}>
			<PlusIcon data-icon="inline-start" />
			{m.new_page()}
		</Button.Root>
	{/if}
	{#if collections.length}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root {...props} variant="outline">
						{m.new_item()}
						<ChevronDownIcon data-icon="inline-end" />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" class="w-48">
				{#each collections as collection (collection.name)}
					<DropdownMenu.Item onSelect={() => (dialog = { type: 'item', collection })}>
						{getItemLabel(collection)}
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
{/snippet}

<Toolbar {actions}>
	<Button.Root href="/" target="_blank" variant="outline">
		<ExternalLinkIcon data-icon="inline-start" />
		{m.visit_site()}
	</Button.Root>
</Toolbar>

{#if dialog?.type === 'page'}
	<CreatePageDialog {config} list={{ search: '', page: 1 }} onclose={close} />
{:else if dialog?.type === 'item'}
	<CreateItemDialog
		collection={dialog.collection}
		list={{ search: '', page: 1, filters: {} }}
		onclose={close}
	/>
{/if}
