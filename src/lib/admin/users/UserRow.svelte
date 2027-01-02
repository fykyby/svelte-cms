<script lang="ts">
	import { Badge, Button, DropdownMenu, Table } from '@fykyby/svelte-ui';
	import BanIcon from '@lucide/svelte/icons/ban';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import KeyIcon from '@lucide/svelte/icons/key-round';
	import UnlockIcon from '@lucide/svelte/icons/lock-open';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import SendIcon from '@lucide/svelte/icons/send';
	import ShieldOffIcon from '@lucide/svelte/icons/shield-off';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import type { UserSummary } from '../../core/users.js';
	import TwoFactorState from './TwoFactorState.svelte';

	interface Props {
		user: UserSummary;
		/** Whether there is a menu to change it. */
		canManage: boolean;
		/** Whether this is who is signed in. They can't lock themselves out. */
		isSelf: boolean;
		onedit: () => void;
		onchangepassword: () => void;
		/** Suspends the account, or ends that. */
		onsuspend: () => void;
		/** Turns off two-factor authentication. */
		onremovetwofactor: () => void;
		onremove: () => void;
		onrenew: () => void;
		oncancel: () => void;
	}

	let {
		user,
		canManage,
		isSelf,
		onedit,
		onchangepassword,
		onsuspend,
		onremovetwofactor,
		onremove,
		onrenew,
		oncancel
	}: Props = $props();
</script>

<Table.Row>
	<!-- `max-w-0` lets long text be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		{#if user.invitation}
			<Badge.Root variant={user.invitation === 'expired' ? 'warning' : 'secondary'}>
				{user.invitation === 'expired' ? m.invitation_expired() : m.invited()}
			</Badge.Root>
		{:else}
			<div class="flex items-center gap-2">
				<div class="min-w-0 truncate font-medium">
					{user.name}
					{#if isSelf}<span class="font-normal text-muted-foreground">{m.you_marker()}</span>{/if}
				</div>
				{#if user.suspended}<Badge.Root variant="warning">{m.suspended()}</Badge.Root>{/if}
			</div>
		{/if}
		<!-- Small screens have no room for the other columns. -->
		<div class="truncate text-muted-foreground sm:hidden">{user.email}</div>
		<div class="text-muted-foreground sm:hidden">{user.roleName}</div>
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate">{user.email}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">{user.roleName}</Table.Cell>
	<Table.Cell class="max-sm:hidden">
		{#if !user.invitation}<TwoFactorState on={user.twoFactor} />{/if}
	</Table.Cell>
	{#if canManage}
		<Table.Cell>
			{#if !isSelf}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button.Root
								{...props}
								variant="ghost"
								size="icon"
								aria-label={m.actions_for({ path: user.email })}
							>
								<EllipsisIcon />
							</Button.Root>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-52">
						{#if user.invitation}
							<DropdownMenu.Item onSelect={onrenew}>
								<SendIcon />
								{m.send_new_link()}
							</DropdownMenu.Item>
							<DropdownMenu.Separator />
							<DropdownMenu.Item variant="destructive" onSelect={oncancel}>
								<TrashIcon />
								{m.cancel_invitation()}
							</DropdownMenu.Item>
						{:else}
							<DropdownMenu.Item onSelect={onedit}>
								<PencilIcon />
								{m.edit()}
							</DropdownMenu.Item>
							<DropdownMenu.Item onSelect={onchangepassword}>
								<KeyIcon />
								{m.change_password()}
							</DropdownMenu.Item>
							{#if user.twoFactor}
								<DropdownMenu.Item onSelect={onremovetwofactor}>
									<ShieldOffIcon />
									{m.turn_off_2fa()}
								</DropdownMenu.Item>
							{/if}
							<DropdownMenu.Item onSelect={onsuspend}>
								{#if user.suspended}<UnlockIcon /> {m.unsuspend()}{:else}<BanIcon />
									{m.suspend()}{/if}
							</DropdownMenu.Item>
							<DropdownMenu.Separator />
							<DropdownMenu.Item variant="destructive" onSelect={onremove}>
								<TrashIcon />
								{m.remove()}
							</DropdownMenu.Item>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{:else}
				<!-- As high as the button, so that all rows have the same height. -->
				<div class="h-10"></div>
			{/if}
		</Table.Cell>
	{/if}
</Table.Row>
