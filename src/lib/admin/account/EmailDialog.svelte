<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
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
				<Dialog.Title>Check your email</Dialog.Title>
				<Dialog.Description>
					Open the link we sent to {change.result.email} within an hour. Until then, you log in with your
					old email.
				</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer>
				<Button.Root onclick={() => (open = false)}>Done</Button.Root>
			</Dialog.Footer>
		{:else}
			<Dialog.Header>
				<Dialog.Title>Change email</Dialog.Title>
				<Dialog.Description>We'll send a link to the new address to confirm it.</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={change.fields.issues()} />
				<FormField
					label="New email"
					autocomplete="email"
					{...change.fields.email.as('email')}
					issues={change.fields.email.issues()}
				/>
				<FormField
					label="Current password"
					autocomplete="current-password"
					{...change.fields._password.as('password')}
					issues={change.fields._password.issues()}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!change.pending}>Send link</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
