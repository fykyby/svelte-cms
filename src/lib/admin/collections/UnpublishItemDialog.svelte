<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { ItemSummary } from '../../core/collections.js';
	import { listItems, unpublishItem } from '../../remote/admin-collections.remote.js';

	let { item, onclose }: { item: ItemSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const unpublish = unpublishItem.for(uid);

	const form = unpublish.enhance(async (form) => {
		if (!(await form.submit().updates(listItems)) || !unpublish.result) return;
		toast.success(`${item.title} is no longer live`);
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Unpublish {item.title}?</AlertDialog.Title>
			<AlertDialog.Description>
				Visitors can't open it or see it in lists until you publish it again. Your saved draft
				stays.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...unpublish.fields.id.as('hidden', item.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!unpublish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!unpublish.pending}>Unpublish item</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
