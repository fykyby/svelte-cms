<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { resetPassword } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import WrongLink from './WrongLink.svelte';

	const { _token, _password } = resetPassword.fields;
	const token = $derived(page.url.searchParams.get('token'));
</script>

{#if resetPassword.result}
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
	</form>
{:else}
	<WrongLink href="/forgot-password" />
{/if}
