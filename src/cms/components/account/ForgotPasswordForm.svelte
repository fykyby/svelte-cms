<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { forgotPassword } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	const { email } = forgotPassword.fields;
</script>

{#if forgotPassword.result}
	<p role="status">
		If {forgotPassword.result.email} has an account, we sent a link to choose a new password.
	</p>
{:else}
	<form {...forgotPassword} class="grid gap-6" novalidate>
		<FormErrors issues={forgotPassword.fields.issues()} />
		<FormField
			label="Email"
			autocomplete="username"
			{...email.as('email')}
			issues={email.issues()}
		/>
		<Button.Root type="submit" loading={!!forgotPassword.pending}>Send link</Button.Root>
	</form>
{/if}
