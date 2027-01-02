<script lang="ts">
	import { Badge, Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import BanIcon from '@lucide/svelte/icons/ban';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import KeyIcon from '@lucide/svelte/icons/key-round';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import ShieldOffIcon from '@lucide/svelte/icons/shield-off';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UnlockIcon from '@lucide/svelte/icons/lock-open';
	import { m } from '../../paraglide/messages.js';
	import { showDate } from '../../core/admin-dates.js';
	import { uploadListPath } from '../../core/uploads.js';
	import type { VisitorSummary } from '../../core/users.js';
	import { getAccess } from '../access.js';
	import TwoFactorState from './TwoFactorState.svelte';

	interface Props {
		visitor: VisitorSummary;
		/** Whether there is a menu to change it. */
		canManage: boolean;
		onedit: () => void;
		onchangepassword: () => void;
		/** Suspends the account, or ends that. */
		onsuspend: () => void;
		/** Turns off two-factor authentication. */
		onremovetwofactor: () => void;
		onremove: () => void;
	}

	let {
		visitor,
		canManage,
		onedit,
		onchangepassword,
		onsuspend,
		onremovetwofactor,
		onremove
	}: Props = $props();

	const access = getAccess();
</script>

<Table.Row>
	<!-- `max-w-0` lets long text be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		<div class="flex items-center gap-2">
			<div class="min-w-0 truncate font-medium">{visitor.name}</div>
			{#if visitor.suspended}<Badge.Root variant="warning">{m.suspended()}</Badge.Root>{/if}
		</div>
		<!-- Small screens have no room for the other columns. -->
		<div class="truncate text-muted-foreground sm:hidden">{visitor.email}</div>
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate">{visitor.email}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden"><TwoFactorState on={visitor.twoFactor} /></Table.Cell>
	<Table.Cell class="tabular-nums max-sm:hidden">
		{#if visitor.uploads && access.can('uploads.view')}
			<Link.Root
				href={uploadListPath(visitor.email)}
				variant="subtle"
				aria-label={m.uploads_of({ name: visitor.name, uploads: visitor.uploads })}
			>
				{visitor.uploads}
			</Link.Root>
		{:else}
			{visitor.uploads}
		{/if}
	</Table.Cell>
	<Table.Cell class="tabular-nums max-sm:hidden">{showDate(visitor.createdAt)}</Table.Cell>
	{#if canManage}
		<Table.Cell>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button.Root
							{...props}
							variant="ghost"
							size="icon"
							aria-label={m.actions_for({ path: visitor.email })}
						>
							<EllipsisIcon />
						</Button.Root>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-52">
					<DropdownMenu.Item onSelect={onedit}><PencilIcon /> {m.edit()}</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={onchangepassword}>
						<KeyIcon />
						{m.change_password()}
					</DropdownMenu.Item>
					{#if visitor.twoFactor}
						<DropdownMenu.Item onSelect={onremovetwofactor}>
							<ShieldOffIcon />
							{m.turn_off_2fa()}
						</DropdownMenu.Item>
					{/if}
					<DropdownMenu.Item onSelect={onsuspend}>
						{#if visitor.suspended}<UnlockIcon /> {m.unsuspend()}{:else}<BanIcon />
							{m.suspend()}{/if}
					</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={onremove}>
						<TrashIcon />
						{m.delete_()}
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</Table.Cell>
	{/if}
</Table.Row>
