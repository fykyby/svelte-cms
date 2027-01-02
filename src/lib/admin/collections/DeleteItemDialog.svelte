<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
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
		toast.success('Item deleted');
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
				<AlertDialog.Title>Delete {item.title}?</AlertDialog.Title>
				<AlertDialog.Description>
					{#if places}
						It is used in {places}, and will disappear from there at once, links to it included. You
						can't undo this.
					{:else}
						The item and its content are removed. You can't undo this.
					{/if}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form {...form}>
				<input {...remove.fields.id.as('hidden', item.id)} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
					<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
						Delete item
					</Button.Root>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/if}
