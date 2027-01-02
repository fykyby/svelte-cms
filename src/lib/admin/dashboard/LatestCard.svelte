<script lang="ts">
	import { Card, ItemList } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import PanelsTopLeftIcon from '@lucide/svelte/icons/panels-top-left';
	import { m } from '../../paraglide/messages.js';
	import { showDate, showMoment } from '../../core/admin-dates.js';
	import { draftEditorPath, type ChangedContent } from '../../core/dashboard.js';
	import StatusBadge from '../StatusBadge.svelte';

	let { latest }: { latest: ChangedContent[] } = $props();

	const ICONS = {
		page: FileTextIcon,
		item: DatabaseIcon,
		sharedBlock: BlocksIcon,
		layout: PanelsTopLeftIcon
	};
</script>

<Card.Root>
	<Card.Header>
		<Card.Title level={2}>{m.last_changed()}</Card.Title>
		<Card.Description>{m.pick_up_where_you_or_others_left()}</Card.Description>
	</Card.Header>
	<Card.Content>
		{#if latest.length}
			<ItemList.Root>
				{#each latest as content (`${content.kind} ${content.id}`)}
					{const Icon = $derived(ICONS[content.kind])}
					<ItemList.Item>
						<ItemList.Media class="max-sm:hidden"><Icon /></ItemList.Media>
						<ItemList.Content>
							<ItemList.Title href={draftEditorPath(content)} class="truncate">
								{content.title}
							</ItemList.Title>
							<ItemList.Description class="truncate" title={showMoment(content.updatedAt)}>
								{[content.label, showDate(content.updatedAt), content.savedBy]
									.filter(Boolean)
									.join(' · ')}
							</ItemList.Description>
						</ItemList.Content>
						<ItemList.Actions><StatusBadge status={content.status} /></ItemList.Actions>
					</ItemList.Item>
				{/each}
			</ItemList.Root>
		{:else}
			<p class="text-muted-foreground">{m.nothing_was_created_yet()}</p>
		{/if}
	</Card.Content>
</Card.Root>
