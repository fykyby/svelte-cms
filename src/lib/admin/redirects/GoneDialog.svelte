<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { saveRedirectSchema, type RedirectType } from '../../core/redirects.js';
	import { listRedirects, saveRedirect } from '../../remote/admin-redirects.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The path that leads nowhere now. */
		from: string;
		/** `temporary` for what may be back. */
		type: RedirectType;
		onclose: () => void;
	}

	/** Offers a redirect after a live page or item was unpublished or deleted. */
	let { from, type, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const save = saveRedirect.for(uid);

	const form = save.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !save.result) return;
		toast.success('Redirect created');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Redirect the old path?</Dialog.Title>
			<Dialog.Description>
				<strong class="break-words">{from}</strong> leads nowhere now. A redirect sends visitors
				from old links and search results to another page.
				{#if type === 'temporary'}It stops working once something is live there again.{/if}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts
				issues={[...(save.fields.issues() ?? []), ...(save.fields.from.issues() ?? [])]}
			/>
			<input {...save.fields.from.as('hidden', from)} />
			<input {...save.fields.type.as('hidden', type)} />
			<FormField
				label="To"
				description="A path such as /about, or a full address such as https://example.com."
				{...save.fields.to.as('text')}
				issues={save.fields.to.issues()}
			/>
			<Dialog.Footer>
				<Button.Root variant="outline" disabled={!!save.pending} onclick={() => (open = false)}>
					No redirect
				</Button.Root>
				<Button.Root type="submit" loading={!!save.pending}>Create redirect</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
