<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { Snippet } from 'svelte';
	import { isShared } from '../../core/content.js';
	import { summarize } from '../../core/fields.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import DragHandle from '../sortable/DragHandle.svelte';
	import { moveItem } from '../sortable/order.js';
	import { Sortable } from '../sortable/sortable.svelte.js';
	import type { EditorBlock, EditorState } from './editor-state.svelte.js';

	interface Props {
		editor: EditorState;
		/** The shared blocks on the page, by their id. */
		shared: ReadonlyMap<string, SharedBlockInfo>;
		showIssues: boolean;
		/** Called when a block is clicked. */
		onopen: () => void;
		addButton: Snippet;
		onremove: (index: number, label: string) => void;
	}

	let { editor, shared, showIssues, onopen, addButton, onremove }: Props = $props();

	const sortable = new Sortable((from, to) => moveItem(editor.blocks, from, to));

	function describe(block: EditorBlock) {
		if (!isShared(block)) {
			const definition = editor.definition(block.type);
			return {
				label: definition?.label ?? block.type,
				details: definition ? summarize(definition.fields, block.data) : 'No longer available'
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

<!-- Fits in the window below the header and the toolbar, so that the button to add a block is always
     visible. The 8.5rem are the header and the space around both. In a very low window it keeps room
     for a few blocks, and the page scrolls instead. -->
<nav
	aria-label="Blocks"
	class="flex max-h-[max(16rem,calc(100svh-8.5rem-var(--toolbar-height)))] flex-col gap-2 rounded-chrome glass p-2 lg:sticky lg:top-22"
>
	<!-- Scrolls around the list, not in it: dragging needs the list itself to move. -->
	<div class="min-h-0 overflow-y-auto overscroll-contain rounded-inset">
		<ol class="grid grid-cols-1 gap-1">
			{#each editor.blocks as block, index (block.id)}
				{const info = $derived(describe(block))}
				{const label = $derived(info.label)}
				<li
					data-sortable-item
					aria-label={label}
					style={sortable.style(index)}
					class={[
						'flex items-center rounded-inset px-1',
						index === editor.index && 'lg:bg-sidebar-accent',
						sortable.isDragged(index) ? 'bg-popover shadow-md' : 'hover:bg-sidebar-accent'
					]}
				>
					<DragHandle {sortable} {index} {label} count={editor.blocks.length} />
					<button
						type="button"
						aria-current={index === editor.index}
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
						onclick={() => onremove(index, label)}
					>
						<TrashIcon />
					</Button.Root>
				</li>
			{/each}
		</ol>
	</div>
	{@render addButton()}
</nav>
