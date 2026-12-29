<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { SharedBlockInfo } from '../../core/shared-blocks.js';
	import { deleteSharedBlock, listSharedBlocks } from '../../remote/admin-shared-blocks.remote.js';

	interface Props {
		block: SharedBlockInfo;
		/** Says if the block was deleted. */
		onclose: (deleted: boolean) => void;
	}

	let { block, onclose }: Props = $props();

	let open = $state(true);
	let deleted = false;

	const uid = $props.id();
	const remove = deleteSharedBlock.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listSharedBlocks)) || !remove.result) return;
		toast.success('Shared block deleted');
		deleted = true;
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose(deleted)}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete {block.name}?</AlertDialog.Title>
			<AlertDialog.Description>
				The block and its content are removed. You can't undo this.
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each remove.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>This block can't be deleted yet</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...remove.fields.id.as('hidden', block.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Delete block
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
