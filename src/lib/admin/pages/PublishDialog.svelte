<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { PageBlock } from '../../core/content.js';
	import type { PageSummary } from '../../core/page-settings.js';
	import type { NewerDraft } from '../../core/revisions.js';
	import { listPages, publishPage } from '../../remote/admin-pages.remote.js';

	interface Props {
		page: PageSummary;
		/** The one that an editor shows. Lists publish whatever is saved. */
		revision?: number;
		/** Called instead of publishing if someone else saved something newer than the `revision`. */
		onnewer?: (newer: NewerDraft<PageBlock[]>) => void;
		onclose: () => void;
	}

	let { page, revision, onnewer, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishPage.for(uid);
	// It changes as soon as the page is live, a moment before this closes.
	const isNew = untrack(() => page.status === 'draft');

	const form = publish.enhance(async (form) => {
		if (!(await form.submit().updates(listPages)) || !publish.result) return;
		open = false;
		const { newer } = publish.result;
		if (newer) return onnewer?.(newer);
		toast.success(`${page.path} is live`);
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
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>Publish page</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
