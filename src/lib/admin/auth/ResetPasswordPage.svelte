<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { MIN_PASSWORD_LENGTH, resetPasswordSchema } from '../../core/credentials.js';
	import { FORGOT_PASSWORD_PATH, LOGIN_PATH } from '../../core/paths.js';
	import { checkResetPage, resetPassword } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import AuthCard from './AuthCard.svelte';

	const uid = $props.id();
	const reset = resetPassword.for(uid);

	await checkResetPage();

	const { _token, _password } = reset.fields;
	const token = $derived(page.url.searchParams.get('token') ?? '');
</script>

{#if reset.result}
	<AuthCard title="Password changed" description="You can now log in with your new password.">
		<Button.Root href={LOGIN_PATH} class="w-full">Log in</Button.Root>
	</AuthCard>
{:else}
	<AuthCard title="Choose a new password" description="This logs you out on all devices.">
		<form {...reset.preflight(resetPasswordSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={reset.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<FormField
				label="New password"
				description="At least {MIN_PASSWORD_LENGTH} characters."
				autocomplete="new-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!reset.pending}>Change password</Button.Root>
			<Link.Root href={FORGOT_PASSWORD_PATH} class="justify-self-center text-subhead">
				Get a new link
			</Link.Root>
		</form>
	</AuthCard>
{/if}
