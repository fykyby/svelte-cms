<script lang="ts">
	import { Alert, Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { saveRedirectSchema, type RedirectSummary } from '../../core/redirects.js';
	import { listRedirects, saveRedirect } from '../../remote/admin-redirects.remote.js';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The one to change. Without it, the dialog creates a redirect. */
		redirect?: RedirectSummary;
		onclose: () => void;
	}

	let { redirect, onclose }: Props = $props();

	let open = $state(true);

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const save = saveRedirect.for(uid);

	const form = save.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !save.result) return;
		toast.success(redirect ? 'Redirect saved' : 'Redirect created');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{redirect ? 'Edit redirect' : 'New redirect'}</Dialog.Title>
			<Dialog.Description>It works as soon as you save it.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			{#each save.fields.issues() ?? [] as { message } (message)}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Title>{message}</Alert.Title>
				</Alert.Root>
			{/each}
			{#if redirect}<input {...save.fields.redirectId.as('hidden', redirect.id)} />{/if}
			<FormField
				label="From"
				description="A path on this site without a live page, such as /old-page."
				{...save.fields.from.as('text', redirect?.from)}
				issues={save.fields.from.issues()}
			/>
			<FormField
				label="To"
				description="A path such as /about, or a full address such as https://example.com."
				{...save.fields.to.as('text', redirect?.to)}
				issues={save.fields.to.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>
					{redirect ? 'Save' : 'Create redirect'}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
