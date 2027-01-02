<script lang="ts">
	import { Alert, Button, Link } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { signInSchema } from '../../core/credentials.js';
	import { FORGOT_PASSWORD_PATH } from '../../core/paths.js';
	import { canSendEmail, checkAuthPage, signIn } from '../../remote/auth.remote.js';
	import AuthCard from './AuthCard.svelte';
	import FormField from '../FormField.svelte';

	await checkAuthPage('login');

	const offersReset = $derived(await canSendEmail());

	const { email, _password } = signIn.fields;
	const formIssues = $derived(signIn.fields.issues() ?? []);
</script>

<AuthCard title={m.log_in_title()} description={m.log_in_to_manage_this_site()}>
	<form {...signIn.preflight(signInSchema)} class="grid gap-6" novalidate>
		{#each formIssues as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{message}</Alert.Title>
			</Alert.Root>
		{/each}
		<FormField
			label={m.email()}
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<FormField
			label={m.password()}
			autocomplete="current-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!signIn.pending}>{m.log_in()}</Button.Root>
		{#if offersReset}
			<Link.Root href={FORGOT_PASSWORD_PATH} class="justify-self-center text-subhead">
				{m.forgot_your_password()}
			</Link.Root>
		{/if}
	</form>
</AuthCard>
