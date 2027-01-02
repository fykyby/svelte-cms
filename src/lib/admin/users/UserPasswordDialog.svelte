<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { MIN_PASSWORD_LENGTH } from '../../core/credentials.js';
	import { setUserPasswordSchema } from '../../core/users.js';
	import { setUserPassword } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** A user or a visitor. */
		user: { id: string; name?: string };
		onclose: () => void;
	}

	let { user, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const change = setUserPassword.for(uid);

	const form = change.preflight(setUserPasswordSchema).enhance(async (form) => {
		// The list doesn't show anything about passwords, so there is nothing to refresh.
		if (!(await form.submit().updates()) || !change.result) return;
		toast.success(m.password_changed());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.change_password_title()}</Dialog.Title>
			<Dialog.Description>
				{m.this_logs_out_everywhere_they_arent_told({ name: user.name ?? '' })}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={change.fields.issues()} />
			<input {...change.fields.id.as('hidden', user.id)} />
			<FormField
				label={m.new_password()}
				description={m.at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })}
				autocomplete="new-password"
				{...change.fields._password.as('password')}
				issues={change.fields._password.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!change.pending}>{m.change_password()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
