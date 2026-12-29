<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { signUpSchema } from '../../core/credentials.js';
	import { checkAuthPage, signUp } from '../../remote/auth.remote.js';
	import AuthCard from './AuthCard.svelte';
	import FormField from '../FormField.svelte';

	await checkAuthPage('sign-up');

	const { name, email, _password } = signUp.fields;
</script>

<AuthCard
	title="Create the admin account"
	description="This site has no users yet. The account you create here will manage it."
>
	<form {...signUp.preflight(signUpSchema)} class="grid gap-6" novalidate>
		<FormField label="Name" autocomplete="name" {...name.as('text')} issues={name.issues()} />
		<FormField
			label="Email"
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<FormField
			label="Password"
			description="At least 12 characters."
			autocomplete="new-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!signUp.pending}>Create account</Button.Root>
	</form>
</AuthCard>
