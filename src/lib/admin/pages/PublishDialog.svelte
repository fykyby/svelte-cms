<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { PageSummary } from '../../core/page-settings.js';
	import { listPages, publishPage } from '../../remote/admin-pages.remote.js';

	let { page, onclose }: { page: PageSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishPage.for(uid);
	// It changes as soon as the page is live, a moment before this closes.
	const isNew = untrack(() => page.status === 'draft');

	const form = publish.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !publish.result) return;
		toast.success(`${page.path} is live`);
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Publish {page.path}?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if isNew && page.collection}
					Everyone will be able to open the live items of its collection.
				{:else if isNew}
					Everyone will be able to open the page.
				{:else}
					The saved draft will take the place of what visitors see now.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>This page can't be published yet</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', page.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>Publish page</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
