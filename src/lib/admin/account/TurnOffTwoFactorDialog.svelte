<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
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
		toast.success('Two-factor authentication turned off');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Turn Off Two-Factor Authentication</Dialog.Title>
			<Dialog.Description>
				Your password will be enough to log in. To use another phone, turn this off and on again.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={turnOff.fields.issues()} />
			<FormField
				label="Current password"
				autocomplete="current-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" variant="destructive" loading={!!turnOff.pending}>
					Turn off
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
