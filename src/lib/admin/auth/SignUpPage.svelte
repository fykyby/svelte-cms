<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { MIN_PASSWORD_LENGTH, signUpSchema } from '../../core/credentials.js';
	import { checkAuthPage, signUp } from '../../remote/auth.remote.js';
	import AuthCard from './AuthCard.svelte';
	import FormField from '../FormField.svelte';

	await checkAuthPage('sign-up');

	const { name, email, _password } = signUp.fields;
</script>

<AuthCard title={m.create_the_admin_account()} description={m.this_site_has_no_users_yet_the()}>
	<form {...signUp.preflight(signUpSchema)} class="grid gap-6" novalidate>
		<FormField
			label={m.your_name()}
			autocomplete="name"
			{...name.as('text')}
			issues={name.issues()}
		/>
		<FormField
			label={m.email()}
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<FormField
			label={m.password()}
			description={m.at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })}
			autocomplete="new-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!signUp.pending}>{m.create_account()}</Button.Root>
	</form>
</AuthCard>
