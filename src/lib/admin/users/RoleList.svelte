<script lang="ts">
	import { Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { rolePath } from '../../core/paths.js';
	import type { RoleSummary } from '../../core/roles.js';
	import { listRoles } from '../../remote/admin-roles.remote.js';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import CreateRoleDialog from './CreateRoleDialog.svelte';
	import DeleteRoleDialog from './DeleteRoleDialog.svelte';

	/** The section of the Users page for what users can do. */
	const roles = $derived(await listRoles());

	let dialog = $state.raw<
		{ type: 'create'; source?: RoleSummary } | { type: 'delete'; role: RoleSummary } | undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'create' })}>
		<PlusIcon data-icon="inline-start" />
		{m.create_role()}
	</Button.Root>
{/snippet}

<Toolbar {actions} />

<TablePanel>
	<Table.Header>
		<Table.Row>
			<Table.Head>{m.name()}</Table.Head>
			<Table.Head>{m.users()}</Table.Head>
			<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
		</Table.Row>
	</Table.Header>
	<Table.Body>
		<Table.Row>
			<Table.Cell class="w-full max-w-0">
				<div class="truncate font-medium">{m.admin_role()}</div>
				<div class="text-muted-foreground">
					{m.can_do_everything_and_manage_users_and_roles()}
				</div>
			</Table.Cell>
			<Table.Cell></Table.Cell>
			<Table.Cell></Table.Cell>
		</Table.Row>
		{#each roles as role (role.id)}
			<Table.Row>
				<Table.Cell class="w-full max-w-0">
					<Link.Root href={rolePath(role.id)} variant="subtle" class="block truncate font-medium">
						{role.name}
					</Link.Root>
				</Table.Cell>
				<Table.Cell class="tabular-nums">{role.users}</Table.Cell>
				<Table.Cell>
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button.Root
									{...props}
									variant="ghost"
									size="icon"
									aria-label={m.actions_for({ path: role.name })}
								>
									<EllipsisIcon />
								</Button.Root>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="w-52">
							<DropdownMenu.Item onSelect={() => (dialog = { type: 'create', source: role })}>
								<CopyIcon />
								{m.duplicate_label()}
							</DropdownMenu.Item>
							<DropdownMenu.Separator />
							<DropdownMenu.Item
								variant="destructive"
								onSelect={() => (dialog = { type: 'delete', role })}
							>
								<TrashIcon />
								{m.delete_()}
							</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</Table.Cell>
			</Table.Row>
		{/each}
	</Table.Body>
</TablePanel>

{#if dialog?.type === 'create'}
	<CreateRoleDialog source={dialog.source} onclose={close} />
{:else if dialog?.type === 'delete'}
	<DeleteRoleDialog role={dialog.role} onclose={close} />
{/if}
