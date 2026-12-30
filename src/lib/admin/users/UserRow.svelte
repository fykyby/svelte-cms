<script lang="ts">
	import { Badge, Button, DropdownMenu, Table } from '@fykyby/svelte-ui';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import SendIcon from '@lucide/svelte/icons/send';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UserCogIcon from '@lucide/svelte/icons/user-cog';
	import type { UserSummary } from '../../core/users.js';
	import { roles } from './roles.js';

	interface Props {
		user: UserSummary;
		/** Whether this is who is signed in. They can't lock themselves out. */
		isSelf: boolean;
		onchangerole: () => void;
		onremove: () => void;
		onrenew: () => void;
		oncancel: () => void;
	}

	let { user, isSelf, onchangerole, onremove, onrenew, oncancel }: Props = $props();
</script>

<Table.Row>
	<!-- `max-w-0` lets long text be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		{#if user.invitation}
			<Badge.Root variant={user.invitation === 'expired' ? 'warning' : 'secondary'}>
				{user.invitation === 'expired' ? 'Invitation expired' : 'Invited'}
			</Badge.Root>
		{:else}
			<div class="truncate font-medium">
				{user.name}
				{#if isSelf}<span class="font-normal text-muted-foreground">(you)</span>{/if}
			</div>
		{/if}
		<!-- Small screens have no room for the other columns. -->
		<div class="truncate text-muted-foreground sm:hidden">{user.email}</div>
		<div class="text-muted-foreground sm:hidden">{roles[user.role].label}</div>
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate">{user.email}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">{roles[user.role].label}</Table.Cell>
	<Table.Cell>
		{#if !isSelf}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button.Root
							{...props}
							variant="ghost"
							size="icon"
							aria-label="Actions for {user.email}"
						>
							<EllipsisIcon />
						</Button.Root>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-52">
					{#if user.invitation}
						<DropdownMenu.Item onSelect={onrenew}><SendIcon /> Send new link</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item variant="destructive" onSelect={oncancel}>
							<TrashIcon /> Cancel invitation
						</DropdownMenu.Item>
					{:else}
						<DropdownMenu.Item onSelect={onchangerole}>
							<UserCogIcon /> Change role
						</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item variant="destructive" onSelect={onremove}>
							<TrashIcon /> Remove
						</DropdownMenu.Item>
					{/if}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</Table.Cell>
</Table.Row>
