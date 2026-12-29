<script lang="ts">
	import { Badge, Button, DropdownMenu, Link, Table, toast } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { PageStatus, PageSummary } from '../../core/page-settings.js';
	import { publishPage } from '../../remote/admin-pages.remote.js';

	interface Props {
		page: PageSummary;
		onedit: () => void;
		ondelete: () => void;
	}

	let { page, onedit, ondelete }: Props = $props();

	const statuses = {
		draft: { label: 'Draft', variant: 'secondary' },
		changed: { label: 'Unpublished changes', variant: 'warning' },
		published: { label: 'Published', variant: 'success' }
	} as const satisfies Record<PageStatus, unknown>;

	const status = $derived(statuses[page.status]);
	const publish = $derived(publishPage.for(page.id));

	const publishForm = $derived(
		publish.enhance(async (form) => {
			if (await form.submit()) toast.success(`“${page.title}” is live`);
			else toast.error(form.fields.allIssues()?.[0]?.message ?? 'The page could not be published');
		})
	);
</script>

{#snippet path()}
	{#if page.status === 'draft'}
		<span class="text-muted-foreground">{page.path}</span>
	{:else}
		<Link.Root href={page.path} target="_blank">{page.path}</Link.Root>
	{/if}
{/snippet}

{#snippet badge()}
	<Badge.Root variant={status.variant}>{status.label}</Badge.Root>
{/snippet}

<Table.Row>
	<Table.Cell>
		<span class="font-medium">{page.title}</span>
		<!-- Small screens have no room for the columns. -->
		<div class="mt-2 grid justify-items-start gap-2 sm:hidden">
			{@render path()}
			{@render badge()}
		</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">{@render path()}</Table.Cell>
	<Table.Cell class="max-sm:hidden">{@render badge()}</Table.Cell>
	<Table.Cell>
		<div class="flex items-center justify-end gap-2">
			{#if page.status !== 'published'}
				<form {...publishForm}>
					<input {...publish.fields.id.as('hidden', page.id)} />
					<Button.Root
						type="submit"
						size="sm"
						variant="outline"
						loading={!!publish.pending}
						aria-label="Publish {page.title}"
					>
						Publish
					</Button.Root>
				</form>
			{/if}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button.Root
							{...props}
							variant="ghost"
							size="icon"
							aria-label="More actions for {page.title}"
						>
							<EllipsisIcon />
						</Button.Root>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-48">
					<DropdownMenu.Item onSelect={onedit}><SettingsIcon /> Settings</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
						<TrashIcon /> Delete
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
	</Table.Cell>
</Table.Row>
