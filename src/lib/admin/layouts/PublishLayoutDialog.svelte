<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { LayoutSummary } from '../../core/layout-draft.js';
	import type { NewerDraft } from '../../core/revisions.js';
	import { publishLayout } from '../../remote/admin-layouts.remote.js';

	interface Props {
		layout: LayoutSummary;
		/** The one that an editor shows. Lists publish whatever is saved. */
		revision?: number;
		/** Called instead of publishing if someone else saved something newer than the `revision`. */
		onnewer?: (newer: NewerDraft<Record<string, unknown>>) => void;
		onclose: () => void;
	}

	let { layout, revision, onnewer, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishLayout.for(uid);

	const form = publish.enhance(async (form) => {
		if (!(await form.submit()) || !publish.result) return;
		open = false;
		const { newer } = publish.result;
		if (newer) return onnewer?.(newer);
		toast.success(m.is_live({ label: layout.label }));
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.publish_label({ label: layout.label })}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.this_changes_every_live_page_that_uses()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{m.this_layout_cant_be_published_yet()}</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.name.as('hidden', layout.name)} />
			{#if revision !== undefined}
				<input {...publish.fields.revision.as('hidden', revision)} />
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>{m.publish_layout()}</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
