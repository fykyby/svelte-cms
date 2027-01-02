<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import type { NewerDraft } from '../../core/revisions.js';
	import { publishSharedBlock } from '../../remote/admin-shared-blocks.remote.js';

	interface Props {
		block: SharedBlockSummary;
		/** The one that an editor shows. Lists publish whatever is saved. */
		revision?: number;
		/** Called instead of publishing if someone else saved something newer than the `revision`. */
		onnewer?: (newer: NewerDraft<Record<string, unknown>>) => void;
		onclose: () => void;
	}

	let { block, revision, onnewer, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishSharedBlock.for(uid);

	const form = publish.enhance(async (form) => {
		if (!(await form.submit()) || !publish.result) return;
		open = false;
		const { newer } = publish.result;
		if (newer) return onnewer?.(newer);
		toast.success(m.is_live({ label: block.name }));
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.publish_named({ path: block.name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if block.livePages === 0}
					{m.no_live_page_has_this_block_yet()}
				{:else if block.livePages === 1}
					{m.this_changes_the_live_page_that_has()}
				{:else}
					{m.this_changes_all_live_pages_that_have_this({ livePages: block.livePages })}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{m.this_block_cant_be_published_yet()}</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', block.id)} />
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>{m.publish_block()}</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
