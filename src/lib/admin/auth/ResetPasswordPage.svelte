<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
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
	<AuthCard title={m.password_changed_title()} description={m.you_can_now_log_in_with_your()}>
		<Button.Root href={LOGIN_PATH} class="w-full">{m.log_in()}</Button.Root>
	</AuthCard>
{:else}
	<AuthCard title={m.choose_a_new_password()} description={m.this_logs_you_out_on_all_devices()}>
		<form {...reset.preflight(resetPasswordSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={reset.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<FormField
				label={m.new_password()}
				description={m.at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })}
				autocomplete="new-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!reset.pending}>{m.change_password()}</Button.Root>
			<Link.Root href={FORGOT_PASSWORD_PATH} class="justify-self-center text-subhead">
				{m.get_a_new_link()}
			</Link.Root>
		</form>
	</AuthCard>
{/if}
