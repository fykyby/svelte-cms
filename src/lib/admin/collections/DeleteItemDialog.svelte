<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { ItemSummary } from '../../core/collections.js';
	import { describeUsage } from '../../core/usage.js';
	import { deleteItem, getItemUsage, listItems } from '../../remote/admin-collections.remote.js';
	import { getAccess } from '../access.js';
	import GoneDialog from '../redirects/GoneDialog.svelte';

	interface Props {
		item: ItemSummary;
		/** Says if the item was deleted. */
		onclose: (deleted: boolean) => void;
	}

	let { item, onclose }: Props = $props();

	const access = getAccess();
	let open = $state(true);
	/** The path that leads nowhere now, to offer a redirect. */
	let gone = $state.raw<string>();
	/** The offer comes after this dialog has faded out. */
	let offering = $state(false);

	const places = $derived(describeUsage(await getItemUsage([item.id])));
	let deleted = false;

	const uid = $props.id();
	const remove = deleteItem.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listItems)) || !remove.result) return;
		toast.success(m.item_deleted());
		deleted = true;
		gone = remove.result.gone;
		open = false;
	});

	function finish() {
		if (gone && access.can('redirects.edit')) offering = true;
		else onclose(deleted);
	}
</script>

{#if offering && gone}
	<GoneDialog from={gone} type="permanent" onclose={() => onclose(deleted)} />
{:else}
	<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>{m.delete_named({ path: item.title })}</AlertDialog.Title>
				<AlertDialog.Description>
					{#if places}
						{m.it_is_used_in_and_will_disappear({ places })}
					{:else}
						{m.the_item_and_its_content_are_removed()}
					{/if}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form {...form}>
				<input {...remove.fields.id.as('hidden', item.id)} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
					<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
						{m.delete_item()}
					</Button.Root>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
