<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { changeEmailSchema } from '../../core/credentials.js';
	import { changeEmail } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const change = changeEmail.for(uid);

	const form = change.preflight(changeEmailSchema).enhance(async (form) => {
		// Nothing has changed yet, so there is nothing to refresh.
		await form.submit().updates();
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		{#if change.result}
			<Dialog.Header>
				<Dialog.Title>{m.check_your_email()}</Dialog.Title>
				<Dialog.Description>
					{m.open_the_link_we_sent_to_email({ email: change.result.email })}
				</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer>
				<Button.Root onclick={() => (open = false)}>{m.done()}</Button.Root>
			</Dialog.Footer>
		{:else}
			<Dialog.Header>
				<Dialog.Title>{m.edit_email()}</Dialog.Title>
				<Dialog.Description>
					{m.well_send_a_link_to_the_new()}
				</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={change.fields.issues()} />
				<FormField
					label={m.new_email()}
					autocomplete="email"
					{...change.fields.email.as('email')}
					issues={change.fields.email.issues()}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!change.pending}>{m.send_link()}</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
