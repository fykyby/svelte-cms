<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { signUp } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';

	const { email } = signUp.fields;
</script>

{#if signUp.result}
	<p role="status">
		We sent an email to {signUp.result.email}. Open the link in it to choose a password.
	</p>
{:else}
	<form {...signUp} class="grid gap-6" novalidate>
		<FormErrors issues={signUp.fields.issues()} />
		<FormField label="Email" autocomplete="email" {...email.as('email')} issues={email.issues()} />
		<Button.Root type="submit" loading={!!signUp.pending}>Continue</Button.Root>
		<p class="text-subhead text-muted-foreground">
			Do you have an account? <Link.Root href="/login">Log in</Link.Root>
		</p>
	</form>
{/if}
