<script lang="ts">
	import { Button, Field, Input } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { createAccount, getSignUp } from '../../actions/account.remote.ts';
	import FormErrors from '../FormErrors.svelte';
	import FormField from '../FormField.svelte';
	import WrongLink from './WrongLink.svelte';

	const { _token, name, _password } = createAccount.fields;
	const token = $derived(page.url.searchParams.get('token') ?? '');
	const found = $derived(await getSignUp(token));
</script>

{#if found}
	<form {...createAccount} class="grid gap-6" novalidate>
		<FormErrors issues={createAccount.fields.issues()} />
		<input {..._token.as('hidden', token)} />
		<!-- Has no name, so it isn't sent. Password managers save it with the password. -->
		<Field.Root>
			<Field.Label>Email</Field.Label>
			<Input.Root type="email" autocomplete="username" readonly value={found.email} />
		</Field.Root>
		<FormField label="Name" autocomplete="name" {...name.as('text')} issues={name.issues()} />
		<FormField
			label="Password"
			description="At least 9 characters."
			autocomplete="new-password"
			{..._password.as('password')}
			issues={_password.issues()}
		/>
		<Button.Root type="submit" loading={!!createAccount.pending}>Create account</Button.Root>
	</form>
{:else}
	<WrongLink href="/sign-up" />
{/if}
