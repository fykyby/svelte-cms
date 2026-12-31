<script lang="ts">
	import { Button, Field, Input } from '@fykyby/svelte-ui';
	import { createAccount } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	/** The second step of signing up, with the link from the email. */
	let { token, email }: { token: string; email: string } = $props();

	const { _token, name, _password } = createAccount.fields;
</script>

<!-- Sent by the browser itself, like in `LogInForm`, as this logs in too. -->
<form method={createAccount.method} action={createAccount.action} class="grid gap-6" novalidate>
	<FormErrors issues={createAccount.fields.issues()} />
	<input {..._token.as('hidden', token)} />
	<!-- Has no name, so it isn't sent. Password managers save it with the password. -->
	<Field.Root>
		<Field.Label>Email</Field.Label>
		<Input.Root type="email" autocomplete="username" readonly value={email} />
	</Field.Root>
	<FormField label="Name" autocomplete="name" {...name.as('text')} issues={name.issues()} />
	<FormField
		label="Password"
		description="At least 9 characters."
		autocomplete="new-password"
		{..._password.as('password')}
		issues={_password.issues()}
	/>
	<Button.Root type="submit">Create account</Button.Root>
</form>
