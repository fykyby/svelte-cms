<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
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
	<AuthCard title={m.email_changed()} description={m.from_now_on_log_in_with_your()}>
		<Button.Root href={ADMIN_PATH} class="w-full">{m.continue()}</Button.Root>
	</AuthCard>
{:else}
	<!-- The link isn't enough: with a typo in the address, someone else gets it. -->
	<AuthCard title={m.confirm_your_new_email()} description={m.it_then_replaces_the_one_you_log()}>
		<form {...confirm.preflight(confirmEmailSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={confirm.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<FormField
				label={m.current_password()}
				autocomplete="current-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!confirm.pending}>{m.confirm_email()}</Button.Root>
		</form>
	</AuthCard>
{/if}
