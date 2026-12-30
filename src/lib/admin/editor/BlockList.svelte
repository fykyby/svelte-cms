<script lang="ts">
	import { Button, DragDrop } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { Snippet } from 'svelte';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { isListConnection, omitConnected } from '../../core/connections.js';
	import { isShared } from '../../core/content.js';
	import type { BlockDefinition, CollectionDefinition } from '../../core/definitions.js';
	import { summarize } from '../../core/fields.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import type { EditorBlock, EditorState, OwnBlock } from './editor-state.svelte.js';

	interface Props {
		config: CmsConfig;
		editor: EditorState;
		/** The one whose items the page shows. */
		collection: CollectionDefinition | undefined;
		/** The shared blocks on the page, by their id. */
		shared: ReadonlyMap<string, SharedBlockInfo>;
		showIssues: boolean;
		/** Called when a block is clicked. */
		onopen: () => void;
		addButton: Snippet;
		onremove: (index: number, label: string) => void;
	}

	let { config, editor, collection, shared, showIssues, onopen, addButton, onremove }: Props =
		$props();

	const selected = $derived(editor.blocks[editor.index]?.id);

	/** Its first text. What is connected is different for each item. */
	function describeContent({ fields }: BlockDefinition, { data, connections }: OwnBlock) {
		const typed = summarize(omitConnected(fields, connections), data);
		if (typed !== undefined) return typed;

		const [first] = Object.values(connections);
		if (!first) return;
		if (isListConnection(first)) {
			return `Filled with ${findCollection(config, first.collection)?.label}`;
		}
		return collection && `Shows each ${collection.itemLabel.toLowerCase()}`;
	}

	function describe(block: EditorBlock) {
		if (!isShared(block)) {
			const definition = editor.definition(block.type);
			return {
				label: definition?.label ?? block.type,
				details: definition ? describeContent(definition, block) : 'No longer available'
			};
		}

		const info = shared.get(block.shared);
		const definition = info && editor.definition(info.type);
		return {
			label: info?.name ?? 'Deleted shared block',
			details: definition ? `Shared ${definition.label}` : 'No longer available'
		};
	}
</script>

<!-- Never higher than the room it gets, so that the button to add a block is always visible. Next to a
     form that scrolls with the page, it has a fixed height and stays below the toolbar. -->
<nav
	aria-label="Blocks"
	class="flex min-h-0 flex-col gap-2 rounded-chrome glass p-2 lg:sticky lg:top-36 lg:max-h-64 cms-fill:static cms-fill:max-h-none"
>
	<!-- `relative` keeps the hidden text for screen readers from making the page longer. -->
	<DragDrop.Root class="relative min-h-0 overflow-y-auto overscroll-contain rounded-inset">
		<DragDrop.List
			bind:items={editor.blocks}
			getKey={(block: EditorBlock) => block.id}
			getLabel={(block: EditorBlock) => describe(block).label}
			class="gap-1"
			itemClass="rounded-inset data-lifted:bg-popover data-lifted:shadow-md"
		>
			{#snippet item(block: EditorBlock)}
				{const info = $derived(describe(block))}
				{const label = $derived(info.label)}
				<div
					class={[
						'flex items-center rounded-inset px-1 hover:bg-sidebar-accent',
						block.id === selected && 'lg:bg-sidebar-accent'
					]}
				>
					<DragDrop.Handle />
					<button
						type="button"
						aria-current={block.id === selected}
						class="flex h-14 min-w-0 flex-1 items-center gap-2 rounded-inset px-1 text-left focus-ring"
						onclick={() => {
							editor.select(block.id);
							onopen();
						}}
					>
						<span class="grid min-w-0 flex-1">
							<span class="truncate text-subhead font-medium">{label}</span>
							{#if info.details}
								<span class="truncate text-footnote text-muted-foreground">{info.details}</span>
							{/if}
						</span>
						{#if isShared(block)}
							<BlocksIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						{/if}
						{#if showIssues && editor.issues[block.id]}
							<CircleAlertIcon
								class="size-4 shrink-0 text-destructive-text"
								aria-label="Has mistakes"
							/>
						{/if}
					</button>
					<Button.Root
						variant="ghost"
						size="icon"
						aria-label="Remove {label}"
						onclick={() => onremove(editor.blocks.indexOf(block), label)}
					>
						<TrashIcon />
					</Button.Root>
				</div>
			{/snippet}
		</DragDrop.List>
	</DragDrop.Root>
	{@render addButton()}
</nav>
