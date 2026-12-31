<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { forgotPassword, resetPassword } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	const { email } = forgotPassword.fields;
	const { _token, _password } = resetPassword.fields;
	/** From the link in the email, which leads back here. */
	const token = $derived(page.url.searchParams.get('token'));
</script>

{#if token && resetPassword.result}
	<div class="grid gap-6">
		<p role="status">Your password was changed. You can log in with it now.</p>
		<Button.Root href="/login">Log in</Button.Root>
	</div>
{:else if token}
	<form {...resetPassword} class="grid gap-6" novalidate>
		<FormErrors issues={resetPassword.fields.issues()} />
		<input {..._token.as('hidden', token)} />
		<FormField
			label="New password"
			description="At least 9 characters."
			autocomplete="new-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!resetPassword.pending}>Change password</Button.Root>
		<p class="text-subhead text-muted-foreground">
			The link doesn't work? <Link.Root href="/reset-password">Get a new one</Link.Root>
		</p>
	</form>
{:else if forgotPassword.result}
	<p role="status">
		If {forgotPassword.result.email} has an account, we sent a link to choose a new password.
	</p>
{:else}
	<form {...forgotPassword} class="grid gap-6" novalidate>
		<FormErrors issues={forgotPassword.fields.issues()} />
		<FormField
			label="Email"
			description="We send you a link to choose a new password."
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<Button.Root type="submit" loading={!!forgotPassword.pending}>Send link</Button.Root>
		<p class="text-subhead text-muted-foreground">
			Do you remember it? <Link.Root href="/login">Log in</Link.Root>
		</p>
	</form>
{/if}
