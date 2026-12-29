<script lang="ts">
	import { Alert, AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { SharedBlockSummary } from '../../core/shared-blocks.js';
	import { publishSharedBlock } from '../../remote/admin-shared-blocks.remote.js';

	let { block, onclose }: { block: SharedBlockSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const publish = publishSharedBlock.for(uid);

	const form = publish.enhance(async (form) => {
		if (!(await form.submit()) || !publish.result) return;
		toast.success(`${block.name} is live`);
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Publish {block.name}?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if block.livePages === 0}
					No live page has this block yet.
				{:else if block.livePages === 1}
					This changes the live page that has this block.
				{:else}
					This changes all {block.livePages} live pages that have this block.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#each publish.fields.allIssues() ?? [] as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>This block can't be published yet</Alert.Title>
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/each}
		<form {...form}>
			<input {...publish.fields.id.as('hidden', block.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!publish.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" loading={!!publish.pending}>Publish block</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
