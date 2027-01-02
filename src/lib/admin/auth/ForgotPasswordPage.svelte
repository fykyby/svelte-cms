<script lang="ts">
	import { Button, Link, Text } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { forgotPasswordSchema } from '../../core/credentials.js';
	import { LOGIN_PATH } from '../../core/paths.js';
	import { checkResetPage, requestPasswordReset } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import AuthCard from './AuthCard.svelte';

	// Each visit gets a form without an old result.
	const uid = $props.id();
	const request = requestPasswordReset.for(uid);

	await checkResetPage();

	const { email } = request.fields;
</script>

{#if request.result}
	<AuthCard title={m.check_your_email()} description={m.the_link_works_for_one_hour()}>
		<div class="grid gap-6">
			<Text.Root role="status">
				{m.if_email_has_an_account_we_sent({ email: request.result.email })}
			</Text.Root>
			<Link.Root href={LOGIN_PATH} class="justify-self-center text-subhead">
				{m.back_to_login()}
			</Link.Root>
		</div>
	</AuthCard>
{:else}
	<AuthCard title={m.forgot_your_password()} description={m.enter_your_email_and_well_send_you()}>
		<form {...request.preflight(forgotPasswordSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={request.fields.issues()} />
			<FormField
				label={m.email()}
				autocomplete="username"
				{...email.as('email')}
				issues={email.issues()}
			/>
			<Button.Root type="submit" loading={!!request.pending}>{m.send_link()}</Button.Root>
			<Link.Root href={LOGIN_PATH} class="justify-self-center text-subhead">
				{m.back_to_login()}
			</Link.Root>
		</form>
	</AuthCard>
{/if}
