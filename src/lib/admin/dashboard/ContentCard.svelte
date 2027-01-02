<script lang="ts">
	import { Card, Link, Table } from '@fykyby/svelte-ui';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
	import {
		contentListPath,
		type ContentCount,
		type UnpublishedStatus
	} from '../../core/dashboard.js';
	import { MEDIA_PATH } from '../../core/paths.js';

	interface Props {
		counts: ContentCount[];
		files: number;
	}

	let { counts, files }: Props = $props();
</script>

{#snippet name(label: string, href: string)}
	<Table.Cell class="w-full max-w-0 pl-(--card-spacing)">
		<Link.Root {href} variant="subtle" class="block truncate font-medium">{label}</Link.Root>
	</Table.Cell>
{/snippet}

{#snippet number(count: ContentCount, status: UnpublishedStatus, text: string)}
	{#if count[status] && !count.isPrivate}
		<Link.Root
			href={contentListPath(count, status)}
			aria-label="{count.label}: {count[status]} {text}"
		>
			{showNumber(count[status])}
		</Link.Root>
	{:else}
		<span class="text-muted-foreground">–</span>
	{/if}
{/snippet}

<!-- About as high as the last changes next to it. A site can have many collections, so the rows scroll
     below the headings. -->
<Card.Root
	class={[
		'max-h-136 pb-0',
		'*:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:overscroll-contain',
		'**:data-[slot=table-header]:sticky **:data-[slot=table-header]:top-0 **:data-[slot=table-header]:z-10',
		'**:data-[slot=table-header]:glass **:data-[slot=table-header]:glass-docked',
		// The border of their row scrolls away, as in a `TablePanel`.
		'**:data-[slot=table-head]:relative **:data-[slot=table-head]:after:absolute **:data-[slot=table-head]:after:inset-x-0 **:data-[slot=table-head]:after:-bottom-px **:data-[slot=table-head]:after:border-b **:data-[slot=table-head]:after:border-border'
	]}
>
	<Card.Header>
		<Card.Title level={2}>{m.content()}</Card.Title>
		<Card.Description>{m.what_the_site_has_and_what_isnt()}</Card.Description>
	</Card.Header>
	<Table.Root>
		<Table.Header>
			<Table.Row>
				<Table.Head class="pl-(--card-spacing)">{m.kind()}</Table.Head>
				<Table.Head class="text-right">{m.total()}</Table.Head>
				<Table.Head class="text-right">{m.drafts()}</Table.Head>
				<Table.Head class="pr-(--card-spacing) text-right">{m.changed()}</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each counts as count (`${count.kind} ${count.collection}`)}
				<Table.Row>
					{@render name(count.label, contentListPath(count))}
					<Table.Cell class="text-right tabular-nums">{showNumber(count.total)}</Table.Cell>
					<Table.Cell class="text-right tabular-nums">
						{@render number(count, 'draft', 'drafts')}
					</Table.Cell>
					<Table.Cell class="pr-(--card-spacing) text-right tabular-nums">
						{@render number(count, 'changed', m.with_unpublished_changes())}
					</Table.Cell>
				</Table.Row>
			{/each}
			<Table.Row>
				{@render name(m.media(), MEDIA_PATH)}
				<Table.Cell class="text-right tabular-nums">{showNumber(files)}</Table.Cell>
				<Table.Cell class="text-right text-muted-foreground">–</Table.Cell>
				<Table.Cell class="pr-(--card-spacing) text-right text-muted-foreground">–</Table.Cell>
			</Table.Row>
		</Table.Body>
	</Table.Root>
</Card.Root>
