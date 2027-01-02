<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(m.is_live_label({ path: page.path }));
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.publish_named({ path: page.path })}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if isNew && page.collection}
					{m.everyone_will_be_able_to_open_the()}
				{:else if isNew}
					{m.everyone_will_be_able_to_open_the_page()}
				{:else}
					{m.the_saved_draft_will_take_the_place()}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{m.this_page_cant_be_published_yet()}</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', page.id)} />
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>{m.publish_page()}</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
