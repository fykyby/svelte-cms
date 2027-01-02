<script lang="ts" generics="Row extends { id: string; status?: PageStatus }">
	import { Button } from '@fykyby/svelte-ui';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import XIcon from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { PageStatus } from '../../core/page-settings.js';
	import ToolbarButton from '../ToolbarButton.svelte';
	import type { Selection } from './selection.svelte.js';

	interface Props {
		selection: Selection<Row>;
		/** Gets those that aren't live as they are. Left out if nobody, or not this role, can publish them. */
		onpublish?: (rows: Row[]) => void;
		/** Gets those that are live. */
		onunpublish?: (rows: Row[]) => void;
		/** Left out if the role can't delete them. */
		ondelete?: (rows: Row[]) => void;
		/** More buttons, before the one to delete. */
		children?: Snippet;
	}

	/** Takes the place of the other buttons in a `Toolbar` while rows are selected. */
	let { selection, onpublish, onunpublish, ondelete, children }: Props = $props();

	const publishable = $derived(selection.rows.filter(({ status }) => status !== 'published'));
	const live = $derived(selection.rows.filter(({ status }) => status !== 'draft'));
</script>

{#if onpublish}
	<ToolbarButton
		label={m.publish()}
		Icon={GlobeIcon}
		disabled={!publishable.length}
		onclick={() => onpublish(publishable)}
	/>
{/if}
{#if onunpublish}
	<ToolbarButton
		label={m.unpublish()}
		Icon={GlobeOffIcon}
		disabled={!live.length}
		onclick={() => onunpublish(live)}
	/>
{/if}
{@render children?.()}
{#if ondelete}
	<ToolbarButton
		label={m.delete_()}
		Icon={TrashIcon}
		variant="destructive"
		onclick={() => ondelete(selection.rows)}
	/>
{/if}
<div class="flex items-center gap-2">
	<Button.Root
		variant="ghost"
		size="icon"
		aria-label={m.clear_selection()}
		title={m.clear_selection()}
		onclick={() => selection.setAll(false)}
	>
		<XIcon />
	</Button.Root>
	<span class="text-subhead text-muted-foreground tabular-nums" role="status">
		{m.selected({ count: selection.rows.length })}
	</span>
</div>
