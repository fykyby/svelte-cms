<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages, unpublishPage } from '../../remote/admin-pages.remote.js';

	let { page, onclose }: { page: PageSummary; onclose: () => void } = $props();

	let open = $state(true);

	const unpublish = unpublishPage.for(untrack(() => page.id));

	const form = unpublish.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !unpublish.result) return;
		toast.success(`${page.path} is no longer live`);
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Unpublish {page.path}?</AlertDialog.Title>
			<AlertDialog.Description>
				Visitors can't open {page.collection ? 'any item of its collection' : 'the page'} until you publish
				it again. Your saved draft stays.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...unpublish.fields.id.as('hidden', page.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!unpublish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!unpublish.pending}>Unpublish page</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
