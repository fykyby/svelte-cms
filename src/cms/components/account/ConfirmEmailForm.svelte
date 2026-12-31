<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { confirmEmail } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import WrongLink from './WrongLink.svelte';

	const { _token, _password } = confirmEmail.fields;
	const token = $derived(page.url.searchParams.get('token'));
</script>

{#if confirmEmail.result}
	<div class="grid gap-6">
		<p role="status">Your email was changed. Log in with the new one from now on.</p>
		<Button.Root href="/account">Continue</Button.Root>
	</div>
{:else if token}
	<!-- The link isn't enough: with a typo in the address, someone else gets it. -->
	<form {...confirmEmail} class="grid gap-6" novalidate>
		<FormErrors issues={confirmEmail.fields.issues()} />
		<input {..._token.as('hidden', token)} />
		<FormField
			label="Current password"
			autocomplete="current-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!confirmEmail.pending}>Confirm email</Button.Root>
	</form>
{:else}
	<WrongLink href="/account" />
{/if}
