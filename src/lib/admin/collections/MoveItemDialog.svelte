<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { moveItemSchema, type ItemSummary } from '../../core/collections.js';
	import type { CollectionDefinition } from '../../core/definitions.js';
	import { SLUG_LABELS } from '../../core/slugs.js';
	import { listItems, moveItem, redirectMovedItem } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import FormAlerts from '../FormAlerts.svelte';
	import RedirectOffer from '../redirects/RedirectOffer.svelte';
	import SlugField from './SlugField.svelte';

	interface Props {
		collection: CollectionDefinition;
		item: ItemSummary;
		onclose: () => void;
	}

	let { collection, item, onclose }: Props = $props();

	const access = getAccess();
	let open = $state(true);

	const uid = $props.id();
	const move = moveItem.for(uid);
	const redirect = redirectMovedItem.for(uid);

	/** Set once the path of a live item has changed, to offer a redirect. */
	let moved = $state.raw<{ from: string; to: string }>();
	/** The offer comes after this dialog has faded out. */
	let offering = $state(false);

	const form = move.preflight(moveItemSchema).enhance(async (form) => {
		// Saving also updates `item`.
		const { path: from, status, slug } = item;
		if (!(await form.submit().updates(listItems)) || !move.result) return;
		toast.success(m.was_changed({ slugLabels: SLUG_LABELS[collection.slug]() }));

		if (status !== 'draft' && from && move.result.slug !== slug) {
			moved = { from, to: from.slice(0, -slug.length) + move.result.slug };
		}
		open = false;
	});

	function finish() {
		if (moved && access.can('redirects.edit')) offering = true;
		else onclose();
	}
</script>

{#if offering && moved}
	<RedirectOffer {redirect} id={item.id} {...moved} {onclose} />
{:else}
	<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
		<Dialog.Content class="sm:max-w-md">
			<Dialog.Header>
				<Dialog.Title>{m.edit_label({ label: SLUG_LABELS[collection.slug]() })}</Dialog.Title>
				<Dialog.Description>
					{m.the_last_part_of_its_address_a()}
				</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={move.fields.issues()} />
				<input {...move.fields.id.as('hidden', item.id)} />
				<SlugField
					{collection}
					{...move.fields.slug.as('text', item.slug)}
					issues={move.fields.slug.issues()}
					ongenerate={(id: string) => move.fields.slug.set(id)}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!move.pending}>{m.save()}</Button.Root>
				</Dialog.Footer>
			</form>
		</Dialog.Content>
	</Dialog.Root>
{/if}
