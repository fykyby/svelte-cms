<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import { describeUsage } from '../../core/usage.js';
	import { deleteMedia, getMediaUsage, listMedia } from '../../remote/admin-media.remote.js';

	let { item, onclose }: { item: MediaItem; onclose: () => void } = $props();

	let open = $state(true);

	const places = $derived(describeUsage(await getMediaUsage([item.id])));
	const noun = $derived(item.image ? 'image' : 'file');

	const uid = $props.id();
	const remove = deleteMedia.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listMedia)) || !remove.result) return;
		toast.success(item.image ? 'Image deleted' : 'File deleted');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete “{item.name}”?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if places}
					It is used in {places}, and will disappear from there at once. You can't undo this.
				{:else}
					It isn't used anywhere. You can't undo this.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...remove.fields.id.as('hidden', item.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Delete {noun}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
