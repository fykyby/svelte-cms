<script lang="ts">
	import { EmptyState, Table } from '@fykyby/svelte-ui';
	import ContactIcon from '@lucide/svelte/icons/contact';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { readListQuery } from '../../core/pagination.js';
	import type { VisitorSummary } from '../../core/users.js';
	import { listVisitors } from '../../remote/admin-users.remote.js';
	import { getAccess } from '../access.js';
	import ListPagination from '../ListPagination.svelte';
	import ListSearch from '../ListSearch.svelte';
	import SortHead from '../table/SortHead.svelte';
	import TablePanel from '../table/TablePanel.svelte';
	import Toolbar from '../Toolbar.svelte';
	import EditVisitorDialog from './EditVisitorDialog.svelte';
	import RemoveTwoFactorDialog from './RemoveTwoFactorDialog.svelte';
	import RemoveVisitorDialog from './RemoveVisitorDialog.svelte';
	import SuspendDialog from './SuspendDialog.svelte';
	import UserPasswordDialog from './UserPasswordDialog.svelte';
	import VisitorRow from './VisitorRow.svelte';

	/** The section of the Users page for those with an account on the site. */
	const query = $derived(readListQuery(page.url));
	/** For links, which must not lead to the last search while the results of the next one load. */
	const latest = $derived(readListQuery($state.eager(page.url)));
	const list = $derived(await listVisitors(query));

	/** Others can only look. */
	const isAdmin = $derived(getAccess().isAdmin);

	let dialog = $state.raw<{
		type: 'edit' | 'password' | 'suspend' | 'two-factor' | 'remove';
		visitor: VisitorSummary;
	}>();
	const close = () => (dialog = undefined);
</script>

{#if list.total || query.search}
	<Toolbar><ListSearch label={m.search_visitors()} /></Toolbar>
{/if}

{#if list.total}
	<TablePanel>
		<Table.Header>
			<Table.Row>
				<SortHead label={m.your_name()} column="name" {query} />
				<SortHead label={m.email()} column="email" {query} class="max-sm:hidden" />
				<SortHead label="2FA" column="two-factor" {query} class="max-sm:hidden" />
				<SortHead label={m.uploads()} column="uploads" {query} class="max-sm:hidden" />
				<SortHead label={m.joined()} column="created" {query} class="max-sm:hidden" />
				{#if isAdmin}
					<Table.Head><span class="sr-only">{m.actions()}</span></Table.Head>
				{/if}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each list.items as visitor (visitor.id)}
				<VisitorRow
					{visitor}
					canManage={isAdmin}
					onedit={() => (dialog = { type: 'edit', visitor })}
					onchangepassword={() => (dialog = { type: 'password', visitor })}
					onsuspend={() => (dialog = { type: 'suspend', visitor })}
					onremovetwofactor={() => (dialog = { type: 'two-factor', visitor })}
					onremove={() => (dialog = { type: 'remove', visitor })}
				/>
			{/each}
		</Table.Body>
	</TablePanel>
	<ListPagination {list} query={latest} />
{:else if query.search}
	<p class="text-center text-subhead text-muted-foreground">{m.nothing_found()}</p>
{:else}
	<EmptyState.Root>
		<EmptyState.Icon><ContactIcon /></EmptyState.Icon>
		<EmptyState.Header>
			<EmptyState.Title level={2}>{m.no_visitors_yet()}</EmptyState.Title>
			<EmptyState.Description>
				{m.those_who_create_an_account_on_the()}
			</EmptyState.Description>
		</EmptyState.Header>
	</EmptyState.Root>
{/if}

{#if dialog?.type === 'edit'}
	<EditVisitorDialog visitor={dialog.visitor} onclose={close} />
{:else if dialog?.type === 'password'}
	<UserPasswordDialog user={dialog.visitor} onclose={close} />
{:else if dialog?.type === 'suspend'}
	<SuspendDialog account={dialog.visitor} list={listVisitors} onclose={close} />
{:else if dialog?.type === 'two-factor'}
	<RemoveTwoFactorDialog account={dialog.visitor} list={listVisitors} onclose={close} />
{:else if dialog?.type === 'remove'}
	<RemoveVisitorDialog visitor={dialog.visitor} onclose={close} />
{/if}
