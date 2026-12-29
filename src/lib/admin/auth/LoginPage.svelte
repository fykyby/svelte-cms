<script lang="ts">
	import { Alert, Button, Link } from '@fykyby/svelte-ui';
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

<AuthCard title="Log in" description="Log in to manage this site.">
	<form {...signIn.preflight(signInSchema)} class="grid gap-6" novalidate>
		{#each formIssues as { message } (message)}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Title>{message}</Alert.Title>
			</Alert.Root>
		{/each}
		<FormField
			label="Email"
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<FormField
			label="Password"
			autocomplete="current-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!signIn.pending}>Log in</Button.Root>
		{#if offersReset}
			<Link.Root href={FORGOT_PASSWORD_PATH} class="justify-self-center text-subhead">
				Forgot your password?
			</Link.Root>
		{/if}
	</form>
</AuthCard>
