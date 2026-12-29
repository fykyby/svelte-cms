<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { LayoutSummary } from '../../core/layout-draft.js';
	import { publishLayout } from '../../remote/admin-layouts.remote.js';

	let { layout, onclose }: { layout: LayoutSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishLayout.for(uid);

	const form = publish.enhance(async (form) => {
		if (!(await form.submit()) || !publish.result) return;
		toast.success(`${layout.label} is live`);
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Publish {layout.label}?</AlertDialog.Title>
			<AlertDialog.Description>
				This changes every live page that uses the layout.
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>This layout can't be published yet</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.name.as('hidden', layout.name)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>Publish layout</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
