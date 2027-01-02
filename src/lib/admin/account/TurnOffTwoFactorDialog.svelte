<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { passwordSchema } from '../../core/credentials.js';
	import { hasTwoFactor, turnOffTwoFactor } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const turnOff = turnOffTwoFactor.for(uid);
	const { _password } = turnOff.fields;

	const form = turnOff.preflight(passwordSchema).enhance(async (form) => {
		// Refreshed from here, as the rest of the request on the server still has the old session.
		if (!(await form.submit().updates()) || !turnOff.result) return;
		await hasTwoFactor().refresh();
		toast.success(m.two_factor_authentication_turned_off());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.turn_off_two_factor_authentication()}</Dialog.Title>
			<Dialog.Description>
				{m.your_password_will_be_enough_to_log()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={turnOff.fields.issues()} />
			<FormField
				label={m.current_password()}
				autocomplete="current-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" variant="destructive" loading={!!turnOff.pending}>
					{m.turn_off()}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
