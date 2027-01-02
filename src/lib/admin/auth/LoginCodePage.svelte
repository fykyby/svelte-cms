<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { signInCodeSchema } from '../../core/credentials.js';
	import { LOGIN_CODE_PATH, LOGIN_PATH } from '../../core/paths.js';
	import { checkAuthPage, confirmSignIn } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import AuthCard from './AuthCard.svelte';
	import CodeField from './CodeField.svelte';

	// Each visit gets a form without old errors.
	const uid = $props.id();
	const confirm = confirmSignIn.for(uid);

	await checkAuthPage('code');

	const { _code } = confirm.fields;
	let code = $state('');
	const form = confirm.preflight(signInCodeSchema).enhance(async (form) => {
		if (!(await form.submit())) code = '';
	});

	const usesBackup = $derived(page.url.searchParams.has('backup'));
</script>

<!-- The second step of logging in, for those with two-factor authentication. -->
<AuthCard title={m.enter_your_code()} description={m.this_account_needs_a_code_to_log()}>
	<form {...form} class="grid gap-6" novalidate>
		<FormAlerts issues={confirm.fields.issues()} />
		{#if usesBackup}
			<FormField
				label={m.backup_code()}
				description={m.one_of_those_you_saved_when_you()}
				autocomplete="off"
				autocapitalize="off"
				spellcheck={false}
				{..._code.as('text')}
				issues={_code.issues()}
			/>
		{:else}
			<CodeField
				name={_code.as('text').name}
				bind:value={code}
				autofocus
				description={m.open_your_authenticator_app_to_see_it()}
				issues={_code.issues()}
			/>
		{/if}
		<Button.Root type="submit" loading={!!confirm.pending}>{m.log_in()}</Button.Root>
		<div class="grid justify-items-center gap-3 text-subhead">
			{#if usesBackup}
				<Link.Root href={LOGIN_CODE_PATH}>{m.use_your_authenticator_app()}</Link.Root>
			{:else}
				<Link.Root href="{LOGIN_CODE_PATH}?backup">{m.use_a_backup_code()}</Link.Root>
			{/if}
			<Link.Root href={LOGIN_PATH}>{m.back_to_login()}</Link.Root>
		</div>
	</form>
</AuthCard>
