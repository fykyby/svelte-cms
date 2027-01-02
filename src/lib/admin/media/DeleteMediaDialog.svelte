<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(item.image ? m.image_deleted() : m.file_deleted());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.do_delete({ name: item.name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if places}
					{m.it_is_used_in_and_will_disappear_from({ places })}
				{:else}
					{m.it_isnt_used_anywhere_you_cant_undo()}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...remove.fields.id.as('hidden', item.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.delete_this({ noun })}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
