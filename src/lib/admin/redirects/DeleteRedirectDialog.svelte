<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { RedirectSummary } from '../../core/redirects.js';
	import { deleteRedirect, listRedirects } from '../../remote/admin-redirects.remote.js';

	let { redirect, onclose }: { redirect: RedirectSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = deleteRedirect.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !remove.result) return;
		toast.success(m.redirect_deleted());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.delete_this_redirect()}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if redirect.to === null}
					{m.search_engines_will_no_longer_be_told({ from: redirect.from })}
				{:else}
					{m.will_no_longer_lead_to({ from: redirect.from, to: redirect.to })}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...remove.fields.id.as('hidden', redirect.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.delete_redirect()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
