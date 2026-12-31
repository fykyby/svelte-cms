<script lang="ts">
	import { Button, Link, Text } from '@fykyby/svelte-ui';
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
	<AuthCard title="Check Your Email" description="The link works for one hour.">
		<div class="grid gap-6">
			<Text.Root role="status">
				If {request.result.email} has an account, we sent it a link to choose a new password.
			</Text.Root>
			<Link.Root href={LOGIN_PATH} class="justify-self-center text-subhead">
				Back to login
			</Link.Root>
		</div>
	</AuthCard>
{:else}
	<AuthCard
		title="Forgot your password?"
		description="Enter your email, and we'll send you a link to choose a new one."
	>
		<form {...request.preflight(forgotPasswordSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={request.fields.issues()} />
			<FormField
				label="Email"
				autocomplete="username"
				{...email.as('email')}
				issues={email.issues()}
			/>
			<Button.Root type="submit" loading={!!request.pending}>Send link</Button.Root>
			<Link.Root href={LOGIN_PATH} class="justify-self-center text-subhead">
				Back to login
			</Link.Root>
		</form>
	</AuthCard>
{/if}
