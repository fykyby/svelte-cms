<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { logIn } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import LoggedIn from './LoggedIn.svelte';

	const { email, _password } = logIn.fields;
</script>

<!--
	Sent by the browser itself, which loads the next page anew. SvelteKit would keep what pages
	answered before the login, such as that someone has to log in.
-->
<form method={logIn.method} action={logIn.action} class="grid gap-6" novalidate>
	<LoggedIn />
	<FormErrors issues={logIn.fields.issues()} />
	<FormField label="Email" autocomplete="username" {...email.as('email')} issues={email.issues()} />
	<FormField
		label="Password"
		autocomplete="current-password"
		{..._password.as('password')}
		issues={_password.issues()}
	/>
	<Button.Root type="submit">Log in</Button.Root>
	<div class="flex flex-wrap justify-between gap-2 text-subhead">
		<Link.Root href="/sign-up">Create an account</Link.Root>
		<Link.Root href="/reset-password">Forgot your password?</Link.Root>
	</div>
</form>
