<script lang="ts">
	import { Badge, Button, DropdownMenu, Link, Table } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import LockIcon from '@lucide/svelte/icons/lock';
	import SearchXIcon from '@lucide/svelte/icons/search-x';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import { showDate, showMoment } from '../../core/admin-dates.js';
	import type { PageListQuery } from '../../core/page-lists.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import { getPageDraft } from '../../remote/admin-pages.remote.js';
	import { getAccess } from '../access.js';
	import PreviewItem from '../preview/PreviewItem.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import SelectRow from '../bulk/SelectRow.svelte';
	import VisitItem from './VisitItem.svelte';

	interface Props {
		page: PageSummary;
		/** What the list shows, for the way back from the editor. */
		list: PageListQuery;
		selected: boolean;
		/** Left out if the role can do nothing with several rows. */
		onselect?: (selected: boolean) => void;
		onduplicate: () => void;
		onedit: () => void;
		onpublish: () => void;
		onunpublish: () => void;
		ondelete: () => void;
	}

	let {
		page,
		list,
		selected,
		onselect,
		onduplicate,
		onedit,
		onpublish,
		onunpublish,
		ondelete
	}: Props = $props();

	const access = getAccess();
	const canEdit = $derived(access.can('pages.edit'));
	const canPublish = $derived(access.can('pages.publish'));
</script>

{#snippet date(value: Date)}
	<span class="whitespace-nowrap text-muted-foreground tabular-nums" title={showMoment(value)}>
		{showDate(value)}
	</span>
{/snippet}

{#snippet status()}
	<div class="flex items-center gap-2">
		<StatusBadge status={page.status} />
		{#if page.loginRequired}
			<Badge.Root variant="outline" title={m.only_for_logged_in_visitors()}>
				<LockIcon />
				<span class="sr-only">{m.only_for_logged_in_visitors()}</span>
			</Badge.Root>
		{/if}
		{#if !page.index}
			<Badge.Root variant="outline" title={m.hidden_from_search_engines()}>
				<SearchXIcon />
				<span class="sr-only">{m.hidden_from_search_engines()}</span>
			</Badge.Root>
		{/if}
	</div>
{/snippet}

<Table.Row data-state={selected && 'selected'}>
	<SelectRow name={page.path} {selected} {onselect} />
	<!-- `max-w-0` lets a long path or title be cut off instead of widening the table. -->
	<Table.Cell class="w-full max-w-0 sm:w-1/2">
		<Link.Root href={editorPath(page.id, list)} variant="subtle" class="block truncate font-medium">
			{page.path}
		</Link.Root>
		<!-- Small screens have no room for the other columns. -->
		<div class="mt-2 flex items-center gap-2 sm:hidden">
			{@render status()}
			<span class="truncate text-footnote text-muted-foreground">{page.title}</span>
		</div>
	</Table.Cell>
	<Table.Cell class="w-1/2 max-w-0 max-sm:hidden">
		<div class="truncate text-muted-foreground" title={page.title}>{page.title}</div>
	</Table.Cell>
	<Table.Cell class="max-sm:hidden">{@render status()}</Table.Cell>
	<Table.Cell class="max-lg:hidden">{@render date(page.createdAt)}</Table.Cell>
	<Table.Cell class="max-md:hidden">{@render date(page.updatedAt)}</Table.Cell>
	<Table.Cell>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button.Root
						{...props}
						variant="ghost"
						size="icon"
						aria-label={m.actions_for({ path: page.path })}
					>
						<EllipsisIcon />
					</Button.Root>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-48">
				{#if canPublish && page.status !== 'published'}
					<DropdownMenu.Item onSelect={onpublish}>
						<GlobeIcon />
						{m.publish()}
					</DropdownMenu.Item>
				{/if}
				{#if canPublish && page.status !== 'draft'}
					<DropdownMenu.Item onSelect={onunpublish}>
						<GlobeOffIcon />
						{m.unpublish()}
					</DropdownMenu.Item>
				{/if}
				<!-- Only the page of a collection has to look for something to show. -->
				<PreviewItem
					draft={page.collection
						? getPageDraft(page.id)
						: { current: { preview: { path: page.path } } }}
				/>
				{#if page.status !== 'draft' && !page.collection}<VisitItem path={page.path} />{/if}
				<!-- A collection can only have one page. -->
				{#if canEdit && !page.collection}
					<DropdownMenu.Item onSelect={onduplicate}>
						<CopyIcon />
						{m.duplicate_label()}
					</DropdownMenu.Item>
				{/if}
				{#if canEdit}
					<DropdownMenu.Item onSelect={onedit}><SettingsIcon /> {m.settings()}</DropdownMenu.Item>
				{/if}
				{#if access.can('pages.delete')}
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={ondelete}>
						<TrashIcon />
						{m.delete_()}
					</DropdownMenu.Item>
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Table.Cell>
</Table.Row>
