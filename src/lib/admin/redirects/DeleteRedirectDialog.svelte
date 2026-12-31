<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { RedirectSummary } from '../../core/redirects.js';
	import { deleteRedirect, listRedirects } from '../../remote/admin-redirects.remote.js';

	let { redirect, onclose }: { redirect: RedirectSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = deleteRedirect.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !remove.result) return;
		toast.success('Redirect deleted');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete this redirect?</AlertDialog.Title>
			<AlertDialog.Description>
				{#if redirect.to === null}
					Search engines will no longer be told that {redirect.from} is gone for good.
				{:else}
					{redirect.from} will no longer lead to {redirect.to}.
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...remove.fields.id.as('hidden', redirect.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Delete redirect
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
