<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { CmsConfig } from '../../core/config.js';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { summarize } from '../../core/fields.js';
	import DragHandle from '../sortable/DragHandle.svelte';
	import { moveItem } from '../sortable/order.js';
	import { Sortable } from '../sortable/sortable.svelte.js';
	import AddBlock from './AddBlock.svelte';
	import type { EditorState } from './editor-state.svelte.js';

	interface Props {
		config: CmsConfig;
		editor: EditorState;
		showIssues: boolean;
		/** Called when a block is clicked or added. */
		onopen: () => void;
		onremove: (index: number) => void;
	}

	let { config, editor, showIssues, onopen, onremove }: Props = $props();

	const sortable = new Sortable((from, to) => moveItem(editor.blocks, from, to));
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
				{const definition = $derived(editor.definition(block.type))}
				{const label = $derived(definition?.label ?? block.type)}
				{const summary = $derived(definition && summarize(definition.fields, block.data))}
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
							{#if !definition}
								<span class="truncate text-footnote text-muted-foreground">
									No longer available
								</span>
							{:else if summary}
								<span class="truncate text-footnote text-muted-foreground">{summary}</span>
							{/if}
						</span>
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
						onclick={() => onremove(index)}
					>
						<TrashIcon />
					</Button.Root>
				</li>
			{/each}
		</ol>
	</div>
	<AddBlock
		{config}
		class="w-full"
		onadd={(block: BlockDefinition) => {
			editor.add(block);
			onopen();
		}}
	/>
</nav>
