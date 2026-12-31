<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { confirmEmailSchema } from '../../core/credentials.js';
	import { ADMIN_PATH } from '../../core/paths.js';
	import { confirmEmail } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import AuthCard from './AuthCard.svelte';

	const uid = $props.id();
	const confirm = confirmEmail.for(uid);

	const { _token, _password } = confirm.fields;
	const token = $derived(page.url.searchParams.get('token') ?? '');
</script>

{#if confirm.result}
	<AuthCard title="Email Changed" description="From now on, log in with your new email.">
		<Button.Root href={ADMIN_PATH} class="w-full">Continue</Button.Root>
	</AuthCard>
{:else}
	<!-- The link isn't enough: with a typo in the address, someone else gets it. -->
	<AuthCard title="Confirm Your New Email" description="It then replaces the one you log in with.">
		<form {...confirm.preflight(confirmEmailSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={confirm.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<FormField
				label="Current password"
				autocomplete="current-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!confirm.pending}>Confirm email</Button.Root>
		</form>
	</AuthCard>
{/if}
