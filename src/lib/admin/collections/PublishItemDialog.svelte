<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { ItemSummary } from '../../core/collections.js';
	import type { NewerDraft } from '../../core/revisions.js';
	import { listItems, publishItem } from '../../remote/admin-collections.remote.js';

	interface Props {
		item: ItemSummary;
		/** The one that an editor shows. Lists publish whatever is saved. */
		revision?: number;
		/** Called instead of publishing if someone else saved something newer than the `revision`. */
		onnewer?: (newer: NewerDraft<Record<string, unknown>>) => void;
		onclose: () => void;
	}

	let { item, revision, onnewer, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishItem.for(uid);
	// It changes as soon as the item is live, a moment before this closes.
	const isNew = untrack(() => item.status === 'draft');

	const form = publish.enhance(async (form) => {
		if (!(await form.submit().updates(listItems)) || !publish.result) return;
		open = false;
		const { newer } = publish.result;
		if (newer) return onnewer?.(newer);
		toast.success(`${item.title} is live`);
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Publish {item.title}?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if !isNew}
					The saved draft will take the place of what visitors see now.
				{:else if item.path}
					Everyone will be able to open it at {item.path}, and it shows up in lists.
				{:else if item.hasPage}
					It shows up in lists. Visitors can't open it yet, as its address has the slug of an item
					that isn't live.
				{:else}
					It shows up in lists. Visitors can't open it yet, as there is no live page for the items
					of this collection.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>This item can't be published yet</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', item.id)} />
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>Publish item</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
