<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { PageSummary } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import StatusBadge from '../StatusBadge.svelte';
	import { createPublishForm } from './publish-form.js';
	import VisitItem from './VisitItem.svelte';

	interface Props {
		page: PageSummary;
		onedit: () => void;
		onunpublish: () => void;
		ondelete: () => void;
	}

	let { page, onedit, onunpublish, ondelete }: Props = $props();

	const uid = $props.id();
	const { publish, form } = createPublishForm(uid, () => page);
	let publishForm: HTMLFormElement;
</script>

<Table.Row>
	<!-- `max-w-0` lets a long path be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0">
		<Link.Root href={editorPath(page.id)} variant="subtle" class="block truncate font-medium">
			{page.path}
		</Link.Root>
		<!-- Small screens have no room for the column. -->
		<div class="mt-2 sm:hidden"><StatusBadge status={page.status} /></div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden"><StatusBadge status={page.status} /></Table.Cell>
	<Table.Cell>
		<!-- Outside the menu, which is gone by the time the form is sent. -->
		<form {...form} bind:this={publishForm} hidden>
			<input {...publish.fields.id.as('hidden', page.id)} />
		</form>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="ghost"
						size="icon"
						aria-label="Actions for {page.path}"
						loading={!!publish.pending}
					>
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-48">
				{#if page.status !== 'draft'}<VisitItem path={page.path} />{/if}
				<DropdownMenu.Item onSelect={onedit}><SettingsIcon /> Settings</DropdownMenu.Item>
				{#if page.status !== 'published'}
					<DropdownMenu.Item onSelect={() => publishForm.requestSubmit()}>
						<GlobeIcon /> Publish
					</DropdownMenu.Item>
				{/if}
				{#if page.status !== 'draft'}
					<DropdownMenu.Item onSelect={onunpublish}><GlobeOffIcon /> Unpublish</DropdownMenu.Item>
				{/if}
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
					<TrashIcon /> Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
