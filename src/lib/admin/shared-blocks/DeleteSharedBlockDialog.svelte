<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(m.shared_block_deleted());
		deleted = true;
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose(deleted)}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.delete_named({ path: block.name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.the_block_and_its_content_are_removed_you()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each remove.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{m.this_block_cant_be_deleted_yet()}</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...remove.fields.id.as('hidden', block.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.delete_block()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
