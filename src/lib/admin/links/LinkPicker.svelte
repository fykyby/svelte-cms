<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { m } from '../../paraglide/messages.js';
	import { getItemNoun, getItemLabel } from '../../core/labels.js';
	import type { ItemRow } from '../../core/collections.js';
	import { findCollection } from '../../core/config.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { readLinkTarget, toLink, type LinkTarget } from '../../core/links.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import ItemChooser from '../collections/ItemChooser.svelte';
	import { getConfig } from '../config-context.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import PageChooser from './PageChooser.svelte';

	interface Props {
		/** The link as it is saved now. Asks before another one takes its place. */
		current: string;
		onselect: (link: string, title: string) => void;
		onclose: () => void;
	}

	/** Chooses what a link leads to: a page, or an item on the page of its collection. */
	let { current, onselect, onclose }: Props = $props();

	const config = getConfig();
	const target = $derived(readLinkTarget(current));

	let open = $state(true);
	/** Whose items to choose from. */
	let collection = $state.raw<CollectionDefinition>();

	/** Waits for an answer. */
	let waiting = $state.raw<{ link: string; title: string }>();

	const noun = $derived(collection && getItemNoun(collection));

	function choosePage(page: PageSummary) {
		if (page.collection === null) choose({ kind: 'page', id: page.id }, page.title);
		else collection = findCollection(config, page.collection);
	}

	function choose(next: LinkTarget, title: string) {
		const link = toLink(next);
		// Keeps what comes after the path.
		if (target?.kind === next.kind && target.id === next.id) open = false;
		else if (current) waiting = { link, title };
		else use(link, title);
	}

	function use(link: string, title: string) {
		open = false;
		onselect(link, title);
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>
				{collection
					? m.choose_an_item_title({ itemLabel: getItemLabel(collection) })
					: m.choose_a_page_title()}
			</Dialog.Title>
			<Dialog.Description>
				{collection
					? m.the_link_leads_to_the_page_of({ noun: noun ?? '' })
					: m.the_link_still_works_when_the_page()}
			</Dialog.Description>
		</Dialog.Header>
		{#if collection}
			<ItemChooser
				{collection}
				isChosen={({ id }: ItemRow) => target?.kind === 'item' && target.id === id}
				onchoose={([item]: ItemRow[]) => item && choose({ kind: 'item', id: item.id }, item.title)}
			/>
			<Dialog.Footer>
				<Button.Root variant="outline" onclick={() => (collection = undefined)}>
					<ArrowLeftIcon data-icon="inline-start" />
					{m.all_pages()}
				</Button.Root>
			</Dialog.Footer>
		{:else}
			<PageChooser
				isChosen={({ id }: PageSummary) => target?.kind === 'page' && target.id === id}
				onchoose={choosePage}
			/>
		{/if}
	</Dialog.Content>
</Dialog.Root>

{#if waiting}
	<ConfirmDialog
		title={m.change_the_link()}
		description={m.it_will_lead_to_instead_once_you({ title: waiting.title })}
		action={m.change_link()}
		onconfirm={() => waiting && use(waiting.link, waiting.title)}
		onclose={() => (waiting = undefined)}
	/>
{/if}
