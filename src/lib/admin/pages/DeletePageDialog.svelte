<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { PageSummary } from '../../core/page-settings.js';
	import { deletePage, listPages } from '../../remote/admin-pages.remote.js';

	let { page, onclose }: { page: PageSummary; onclose: () => void } = $props();

	let open = $state(true);

	const remove = deletePage.for(untrack(() => page.id));

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !remove.result) return;
		toast.success('Page deleted');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete {page.path}?</AlertDialog.Title>
			<AlertDialog.Description>
				The page and its content are removed. You can't undo this.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...remove.fields.id.as('hidden', page.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Delete page
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
