<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { changePasswordSchema, MIN_PASSWORD_LENGTH } from '../../core/credentials.js';
	import { changePassword } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const change = changePassword.for(uid);
	const { _currentPassword, _newPassword } = change.fields;

	const form = change.preflight(changePasswordSchema).enhance(async (form) => {
		// Nothing to refresh. Without `.updates()`, SvelteKit would refresh every query, also the one of
		// the login page, which sends anyone who is logged in to the list of pages.
		if (!(await form.submit().updates()) || !change.result) return;
		toast.success(m.password_changed());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_password()}</Dialog.Title>
			<Dialog.Description>{m.this_logs_you_out_on_other_devices()}</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={change.fields.issues()} />
			<FormField
				label={m.current_password()}
				autocomplete="current-password"
				{..._currentPassword.as('password')}
				issues={_currentPassword.issues()}
			/>
			<FormField
				label={m.new_password()}
				description={m.at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })}
				autocomplete="new-password"
				{..._newPassword.as('password')}
				issues={_newPassword.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!change.pending}>{m.change_password()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
