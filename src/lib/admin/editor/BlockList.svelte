<script lang="ts">
	import { DragDrop } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getLabel } from '../../core/labels.js';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { isListConnection, omitConnected } from '../../core/connections.js';
	import { isShared } from '../../core/content.js';
	import type { BlockDefinition, CollectionDefinition } from '../../core/definitions.js';
	import { summarize } from '../../core/fields.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import BlockMenu from './BlockMenu.svelte';
	import {
		canShare,
		type EditorBlock,
		type EditorState,
		type OwnBlock
	} from './editor-state.svelte.js';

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
		/** While the content for the copy of a shared block is loading. */
		detaching: boolean;
		/** Whether the role can only look at it. */
		readOnly: boolean;
		/** Left out if the role can't share blocks. */
		onshare?: (block: OwnBlock) => void;
		ondetach: (id: string, shared: string) => void;
		onsettings: (block: EditorBlock) => void;
		onduplicate: (index: number, label: string) => void;
		onremove: (index: number, label: string) => void;
	}

	let {
		config,
		editor,
		collection,
		shared,
		showIssues,
		onopen,
		addButton,
		detaching,
		readOnly,
		onshare,
		ondetach,
		onsettings,
		onduplicate,
		onremove
	}: Props = $props();

	const selected = $derived(editor.blocks[editor.index]?.id);

	/** Its first text. What is connected is different for each item. */
	function describeContent({ fields }: BlockDefinition, { data, connections }: OwnBlock) {
		const typed = summarize(omitConnected(fields, connections), data);
		if (typed !== undefined) return typed;

		const [first] = Object.values(connections);
		if (!first) return;
		if (isListConnection(first)) {
			const source = findCollection(config, first.collection);
			return m.filled_with({ label: source ? getLabel(source) : first.collection });
		}
		return collection && m.shows_each({ itemNoun: getItemNoun(collection) });
	}

	function describe(block: EditorBlock) {
		if (!isShared(block)) {
			const definition = editor.definition(block.type);
			return {
				definition,
				label: definition ? getLabel(definition) : block.type,
				details: definition ? describeContent(definition, block) : m.no_longer_available()
			};
		}

		const info = shared.get(block.shared);
		const definition = info && editor.definition(info.type);
		return {
			definition,
			label: info?.name ?? m.deleted_shared_block(),
			details: definition ? m.shared({ label: getLabel(definition) }) : m.no_longer_available()
		};
	}
</script>

<!-- Never higher than the room it gets, so that the button to add a block is always visible. Next to a
     form that scrolls with the page, it has a fixed height and stays below the toolbar. -->
<nav
	aria-label={m.blocks()}
	class="flex min-h-0 flex-col gap-2 rounded-chrome glass p-2 lg:sticky lg:top-36 lg:max-h-64 cms-fill:static cms-fill:max-h-none"
>
	<!-- `relative` keeps the hidden text for screen readers from making the page longer. -->
	<DragDrop.Root class="relative min-h-0 overflow-y-auto overscroll-contain rounded-inset">
		<DragDrop.List
			bind:items={editor.blocks}
			disabled={readOnly}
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
					{#if !readOnly}<DragDrop.Handle size="icon" />{/if}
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
								aria-label={m.has_mistakes()}
							/>
						{/if}
					</button>
					{#if !readOnly}
						<BlockMenu
							{label}
							onshare={onshare && !isShared(block) && canShare(info.definition, block)
								? () => onshare(block)
								: undefined}
							ondetach={isShared(block) && info.definition && !detaching
								? () => ondetach(block.id, block.shared)
								: undefined}
							onsettings={info.definition && Object.keys(info.definition.settings).length
								? () => onsettings(block)
								: undefined}
							onduplicate={info.definition
								? () => onduplicate(editor.blocks.indexOf(block), label)
								: undefined}
							onremove={() => onremove(editor.blocks.indexOf(block), label)}
						/>
					{/if}
				</div>
			{/snippet}
		</DragDrop.List>
	</DragDrop.Root>
	{@render addButton()}
</nav>
