<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { MediaItem } from '../../core/media.js';
	import { deleteMedia, getMediaUsage, listMedia } from '../../remote/admin-media.remote.js';

	let { item, onclose }: { item: MediaItem; onclose: () => void } = $props();

	let open = $state(true);

	const usage = $derived(await getMediaUsage(item.id));
	/** An image can be on hundreds of pages. */
	const MAX_PLACES = 5;
	const all = $derived([
		...usage.layouts.map((label) => `the ${label} layout`),
		...usage.sharedBlocks.map((name) => `the shared block “${name}”`),
		...usage.items.map((item) => `the ${item}`),
		...usage.pages
	]);
	const places = $derived(
		all.length > MAX_PLACES
			? [...all.slice(0, MAX_PLACES), `and ${all.length - MAX_PLACES} more`]
			: all
	);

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
				{#if places.length}
					It is used in {places.join(', ')}, and will disappear from there at once. You can't undo
					this.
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
