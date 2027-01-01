<script lang="ts">
	import { Button, CopyButton, Dialog, Field, InputGroup, QrCode } from '@fykyby/svelte-ui';
	import { passwordSchema, signInCodeSchema } from '../../core/credentials.js';
	import { confirmTwoFactor, hasTwoFactor, setUpTwoFactor } from '../../remote/auth.remote.js';
	import CodeField from '../auth/CodeField.svelte';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import BackupCodes from './BackupCodes.svelte';

	/** Turns on two-factor authentication: asks for the password, then for a code, and shows the backup codes. */
	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);
	let code = $state('');

	const uid = $props.id();
	const setUp = setUpTwoFactor.for(uid);
	const confirm = confirmTwoFactor.for(uid);
	const { _password } = setUp.fields;
	const { _code } = confirm.fields;

	// Neither changes a query on the server, where the rest of the request still has the old session.
	const setUpForm = setUp.preflight(passwordSchema).enhance(async (form) => {
		await form.submit().updates();
	});
	const confirmForm = confirm.preflight(signInCodeSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !confirm.result) {
			code = '';
			return;
		}
		await hasTwoFactor().refresh();
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-md">
		{#if setUp.result && confirm.result}
			<BackupCodes
				title="Two-Factor Authentication Is On"
				codes={setUp.result.backupCodes}
				ondone={() => (open = false)}
			/>
		{:else if setUp.result}
			<Dialog.Header>
				<Dialog.Title>Add Your Account to the App</Dialog.Title>
				<Dialog.Description>
					Scan this with your authenticator app, and enter the code that it shows.
				</Dialog.Description>
			</Dialog.Header>
			<form {...confirmForm} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
				<DialogScroll>
					<FormAlerts issues={confirm.fields.issues()} />
					<QrCode.Root
						value={setUp.result.uri}
						label="QR code for your authenticator app"
						class="justify-self-center"
					/>
					<Field.Root>
						<Field.Label>Key</Field.Label>
						<InputGroup.Root>
							<InputGroup.Input readonly value={setUp.result.secret} />
							<CopyButton.Root value={setUp.result.secret} size="icon-sm" />
						</InputGroup.Root>
						<Field.Description>
							If you can't scan the code, type this into the app.
						</Field.Description>
					</Field.Root>
					<CodeField
						name={_code.as('text').name}
						bind:value={code}
						description="It changes every 30 seconds."
						issues={_code.issues()}
					/>
				</DialogScroll>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!confirm.pending}>Turn on</Button.Root>
				</Dialog.Footer>
			</form>
		{:else}
			<Dialog.Header>
				<Dialog.Title>Turn On Two-Factor Authentication</Dialog.Title>
				<Dialog.Description>
					You'll need a code from an authenticator app on your phone each time you log in, and not
					only your password.
				</Dialog.Description>
			</Dialog.Header>
			<form {...setUpForm} class="grid gap-6" novalidate>
				<FormAlerts issues={setUp.fields.issues()} />
				<FormField
					label="Current password"
					autocomplete="current-password"
					{..._password.as('password')}
					issues={_password.issues()}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!setUp.pending}>Continue</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
