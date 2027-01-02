<script lang="ts">
	import { Command } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { MAX_SEARCH_LENGTH } from '../../core/pagination.js';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import { listSharedBlocks } from '../../remote/admin-shared-blocks.remote.js';

	interface Props {
		/** What is typed in the dialog. */
		search: string;
		/** The label of a kind of block. */
		describe: (type: string) => string;
		onselect: (shared: SharedBlockInfo) => void;
	}

	/** The first shared blocks that match. Others show up once more of their name is typed. */
	let { search, describe, onselect }: Props = $props();

	let settled = $state(untrack(() => search));

	// Shortly after the typing stops.
	$effect(() => {
		const next = search.trim().slice(0, MAX_SEARCH_LENGTH);
		const timer = setTimeout(() => (settled = next), 250);
		return () => clearTimeout(timer);
	});

	const list = $derived(await listSharedBlocks({ search: settled, page: 1 }));
</script>

{#if list.items.length}
	<Command.Group heading={m.shared_group()}>
		{#each list.items as shared (shared.id)}
			<Command.Item value={shared.id} keywords={[shared.name]} onSelect={() => onselect(shared)}>
				<span class="min-w-0 truncate">{shared.name}</span>
				<span class="ml-auto shrink-0 text-muted-foreground">{describe(shared.type)}</span>
			</Command.Item>
		{/each}
	</Command.Group>
{/if}
