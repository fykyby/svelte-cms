<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { logIn } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import ConfirmEmailForm from './ConfirmEmailForm.svelte';
	import LoggedIn from './LoggedIn.svelte';

	const { email, _password } = logIn.fields;
	/** From the email that confirms a new address, which may be opened where nobody is logged in. */
	const token = $derived(page.url.searchParams.get('token'));
</script>

{#if token}
	<ConfirmEmailForm {token} />
{:else}
	<form {...logIn} class="grid gap-6" novalidate>
		<LoggedIn />
		<FormErrors issues={logIn.fields.issues()} />
		<FormField
			label="Email"
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<FormField
			label="Password"
			autocomplete="current-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!logIn.pending}>Log in</Button.Root>
		<div class="flex flex-wrap justify-between gap-2 text-subhead">
			<Link.Root href="/sign-up">Create an account</Link.Root>
			<Link.Root href="/reset-password">Forgot your password?</Link.Root>
		</div>
	</form>
{/if}
