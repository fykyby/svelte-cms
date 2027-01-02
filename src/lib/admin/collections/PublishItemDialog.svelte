<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(m.is_live({ label: item.title }));
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.publish_named({ path: item.title })}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if !isNew}
					{m.the_saved_draft_will_take_the_place()}
				{:else if item.path}
					{m.everyone_will_be_able_to_open_it({ path: item.path })}
				{:else if item.hasPage}
					{m.it_shows_up_in_lists_visitors_cant()}
				{:else}
					{m.it_shows_up_in_lists_visitors_cant_open()}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{m.this_item_cant_be_published_yet()}</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', item.id)} />
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>{m.publish_item()}</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
