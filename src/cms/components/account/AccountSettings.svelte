<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import {
		changeEmail,
		changeName,
		changePassword,
		getAccount,
		logOut
	} from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	const user = $derived(await getAccount());

	const { name } = changeName.fields;
	const { email } = changeEmail.fields;
	const { _currentPassword, _newPassword } = changePassword.fields;
</script>

<div class="grid gap-8">
	<form {...changeName} class="grid gap-4" novalidate>
		<FormErrors issues={changeName.fields.issues()} />
		<FormField
			label="Name"
			autocomplete="name"
			{...name.as('text', user.name)}
			issues={name.issues()}
		/>
		<Button.Root type="submit" variant="outline" loading={!!changeName.pending}>
			Save name
		</Button.Root>
		{#if changeName.result}<p role="status">Your name was saved.</p>{/if}
	</form>

	<form {...changeEmail} class="grid gap-4 border-t pt-8" novalidate>
		<FormErrors issues={changeEmail.fields.issues()} />
		<FormField
			label="New email"
			description="Now it is {user.email}."
			autocomplete="email"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<Button.Root type="submit" variant="outline" loading={!!changeEmail.pending}>
			Change email
		</Button.Root>
		{#if changeEmail.result}
			<p role="status">Open the link that we sent to {changeEmail.result.email}.</p>
		{/if}
	</form>

	<form {...changePassword} class="grid gap-4 border-t pt-8" novalidate>
		<FormErrors issues={changePassword.fields.issues()} />
		<FormField
			label="Current password"
			autocomplete="current-password"
			{..._currentPassword.as('password')}
			issues={_currentPassword.issues()}
		/>
		<FormField
			label="New password"
			description="At least 9 characters. It logs you out on other devices."
			autocomplete="new-password"
			{..._newPassword.as('password')}
			issues={_newPassword.issues()}
		/>
		<Button.Root type="submit" variant="outline" loading={!!changePassword.pending}>
			Change password
		</Button.Root>
		{#if changePassword.result}<p role="status">Your password was changed.</p>{/if}
	</form>

	<!-- Sent by the browser itself, which loads the next page anew, so that nothing of this account stays in it. -->
	<form method={logOut.method} action={logOut.action} class="grid border-t pt-8">
		<Button.Root type="submit" variant="ghost">Log out</Button.Root>
	</form>
</div>
