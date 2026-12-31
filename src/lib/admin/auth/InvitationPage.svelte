<script lang="ts">
	import { Button, Field, Input } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { acceptInvitationSchema, MIN_PASSWORD_LENGTH } from '../../core/credentials.js';
	import { LOGIN_PATH } from '../../core/paths.js';
	import { acceptInvitation, getInvitation } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import AuthCard from './AuthCard.svelte';

	const uid = $props.id();
	const accept = acceptInvitation.for(uid);

	const { _token, name, _password } = accept.fields;
	const token = $derived(page.url.searchParams.get('token') ?? '');
	const invitation = $derived(await getInvitation(token));
</script>

{#if invitation}
	<AuthCard title="Create Your Account" description="You have been invited to manage this site.">
		<form {...accept.preflight(acceptInvitationSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={accept.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<!-- Has no name, so it isn't sent. Password managers save it with the password. -->
			<Field.Root>
				<Field.Label>Email</Field.Label>
				<Input.Root type="email" autocomplete="username" readonly value={invitation.email} />
			</Field.Root>
			<FormField label="Name" autocomplete="name" {...name.as('text')} issues={name.issues()} />
			<FormField
				label="Password"
				description="At least {MIN_PASSWORD_LENGTH} characters."
				autocomplete="new-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!accept.pending}>Create account</Button.Root>
		</form>
	</AuthCard>
{:else}
	<AuthCard
		title="This link doesn't work"
		description="It has expired or was already used. Ask whoever invited you for a new one."
	>
		<Button.Root href={LOGIN_PATH} class="w-full">Log in</Button.Root>
	</AuthCard>
{/if}
