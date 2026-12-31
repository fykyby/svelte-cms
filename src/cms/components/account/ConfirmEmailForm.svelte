<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { confirmEmail } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	/** The second step of changing the email, with the link that went to the new one. */
	let { token }: { token: string } = $props();

	const { _token, _password } = confirmEmail.fields;
</script>

{#if confirmEmail.result}
	<div class="grid gap-6">
		<p role="status">Your email was changed. Log in with the new one from now on.</p>
		<Button.Root href="/account">Continue</Button.Root>
	</div>
{:else}
	<!-- The link isn't enough: with a typo in the address, someone else gets it. -->
	<form {...confirmEmail} class="grid gap-6" novalidate>
		<p>Enter your password to confirm your new email.</p>
		<FormErrors issues={confirmEmail.fields.issues()} />
		<input {..._token.as('hidden', token)} />
		<FormField
			label="Current password"
			autocomplete="current-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!confirmEmail.pending}>Confirm email</Button.Root>
		<p class="text-subhead text-muted-foreground">
			The link doesn't work? <Link.Root href="/account">Get a new one</Link.Root>
		</p>
	</form>
{/if}
