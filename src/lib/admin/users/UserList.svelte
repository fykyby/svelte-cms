<script lang="ts">
	import { Button, Table } from '@fykyby/svelte-ui';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { readListQuery } from '../../core/pagination.js';
	import type { UserSummary } from '../../core/users.js';
	import { listUsers } from '../../remote/admin-users.remote.js';
	import { getCurrentUser } from '../../remote/auth.remote.js';
	import { getAccess } from '../access.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import CancelInvitationDialog from './CancelInvitationDialog.svelte';
	import EditUserDialog from './EditUserDialog.svelte';
	import InviteDialog from './InviteDialog.svelte';
	import RemoveTwoFactorDialog from './RemoveTwoFactorDialog.svelte';
	import RemoveUserDialog from './RemoveUserDialog.svelte';
	import RenewInvitationDialog from './RenewInvitationDialog.svelte';
	import SuspendDialog from './SuspendDialog.svelte';
	import UserPasswordDialog from './UserPasswordDialog.svelte';
	import UserRow from './UserRow.svelte';

	/** The section of the Users page for those who can use the admin panel. */
	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listUsers(query));
	const current = $derived(await getCurrentUser());

	/** Others can only look. */
	const isAdmin = $derived(getAccess().isAdmin);

	let dialog = $state.raw<
		| { type: 'invite' }
		| {
				type: 'edit' | 'password' | 'suspend' | 'two-factor' | 'remove' | 'renew' | 'cancel';
				user: UserSummary;
		  }
		| undefined
	>();
	const close = () => (dialog = undefined);
</script>

{#snippet actions()}
	<Button.Root onclick={() => (dialog = { type: 'invite' })}>
		<PlusIcon data-icon="inline-start" />
		{m.invite_user_action()}
	</Button.Root>
{/snippet}

<Toolbar actions={isAdmin ? actions : undefined}><ListSearch label={m.search_users()} /></Toolbar>

{#if list.total}
	<TablePanel>
		<Table.Header>
			<Table.Row>
				<SortHead label={m.your_name()} column="name" {query} />
				<SortHead label={m.email()} column="email" {query} class="max-sm:hidden" />
				<SortHead label={m.role()} column="role" {query} class="max-sm:hidden" />
				<SortHead label="2FA" column="two-factor" {query} class="max-sm:hidden" />
				{#if isAdmin}
					<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
				{/if}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each list.items as user (user.id)}
				<UserRow
					{user}
					canManage={isAdmin}
					isSelf={user.id === current.id}
					onedit={() => (dialog = { type: 'edit', user })}
					onchangepassword={() => (dialog = { type: 'password', user })}
					onsuspend={() => (dialog = { type: 'suspend', user })}
					onremovetwofactor={() => (dialog = { type: 'two-factor', user })}
					onremove={() => (dialog = { type: 'remove', user })}
					onrenew={() => (dialog = { type: 'renew', user })}
					oncancel={() => (dialog = { type: 'cancel', user })}
				/>
			{/each}
		</Table.Body>
	</TablePanel>
	<ListPagination {list} query={latest} />
{:else}
	<p class="text-center text-subhead text-muted-foreground">{m.no_users_found()}</p>
{/if}

{#if dialog?.type === 'invite'}
	<InviteDialog onclose={close} />
{:else if dialog?.type === 'edit'}
	<EditUserDialog user={dialog.user} onclose={close} />
{:else if dialog?.type === 'password'}
	<UserPasswordDialog user={dialog.user} onclose={close} />
{:else if dialog?.type === 'suspend'}
	<SuspendDialog account={dialog.user} list={listUsers} onclose={close} />
{:else if dialog?.type === 'two-factor'}
	<RemoveTwoFactorDialog account={dialog.user} list={listUsers} onclose={close} />
{:else if dialog?.type === 'remove'}
	<RemoveUserDialog user={dialog.user} onclose={close} />
{:else if dialog?.type === 'renew'}
	<RenewInvitationDialog invited={dialog.user} onclose={close} />
{:else if dialog?.type === 'cancel'}
	<CancelInvitationDialog invited={dialog.user} onclose={close} />
{/if}
