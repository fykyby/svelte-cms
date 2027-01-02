<script lang="ts">
	import { Button, Field, Input } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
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
	<AuthCard title={m.create_your_account()} description={m.you_have_been_invited_to_manage_this()}>
		<form {...accept.preflight(acceptInvitationSchema)} class="grid gap-6" novalidate>
			<FormAlerts issues={accept.fields.issues()} />
			<input {..._token.as('hidden', token)} />
			<!-- Has no name, so it isn't sent. Password managers save it with the password. -->
			<Field.Root>
				<Field.Label>{m.email()}</Field.Label>
				<Input.Root type="email" autocomplete="username" readonly value={invitation.email} />
			</Field.Root>
			<FormField
				label={m.your_name()}
				autocomplete="name"
				{...name.as('text')}
				issues={name.issues()}
			/>
			<FormField
				label={m.password()}
				description={m.at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })}
				autocomplete="new-password"
				{..._password.as('password')}
				issues={_password.issues()}
			/>
			<Button.Root type="submit" loading={!!accept.pending}>{m.create_account()}</Button.Root>
		</form>
	</AuthCard>
{:else}
	<AuthCard title={m.this_link_doesnt_work()} description={m.it_has_expired_or_was_already_used()}>
		<Button.Root href={LOGIN_PATH} class="w-full">{m.log_in()}</Button.Root>
	</AuthCard>
{/if}
