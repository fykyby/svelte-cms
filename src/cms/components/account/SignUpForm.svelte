<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { getSignUp, signUp } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import CreateAccountForm from './CreateAccountForm.svelte';
	import LoggedIn from './LoggedIn.svelte';

	const { email } = signUp.fields;
	/** From the link in the email, which leads back here. */
	const token = $derived(page.url.searchParams.get('token'));
	const found = $derived(token ? await getSignUp(token) : undefined);
</script>

{#if token && found}
	<CreateAccountForm {token} email={found.email} />
{:else if signUp.result}
	<p role="status">
		We sent an email to {signUp.result.email}. Open the link in it to choose a password.
	</p>
{:else}
	<form {...signUp} class="grid gap-6" novalidate>
		{#if token}
			<FormErrors
				issues={[{ message: 'This link has expired or was already used. Get a new one here.' }]}
			/>
		{:else}
			<LoggedIn />
		{/if}
		<FormErrors issues={signUp.fields.issues()} />
		<FormField
			label="Email"
			description="We send you a link to choose a password."
			autocomplete="email"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<Button.Root type="submit" loading={!!signUp.pending}>Continue</Button.Root>
		<p class="text-subhead text-muted-foreground">
			Do you have an account? <Link.Root href="/login">Log in</Link.Root>
		</p>
	</form>
{/if}
