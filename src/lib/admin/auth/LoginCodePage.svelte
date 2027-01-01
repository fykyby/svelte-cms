<script lang="ts">
	import { Button, Link } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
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
<AuthCard title="Enter Your Code" description="This account needs a code to log in.">
	<form {...form} class="grid gap-6" novalidate>
		<FormAlerts issues={confirm.fields.issues()} />
		{#if usesBackup}
			<FormField
				label="Backup code"
				description="One of those you saved when you turned this on. Each works once."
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
				description="Open your authenticator app to see it."
				issues={_code.issues()}
			/>
		{/if}
		<Button.Root type="submit" loading={!!confirm.pending}>Log in</Button.Root>
		<div class="grid justify-items-center gap-3 text-subhead">
			{#if usesBackup}
				<Link.Root href={LOGIN_CODE_PATH}>Use your authenticator app</Link.Root>
			{:else}
				<Link.Root href="{LOGIN_CODE_PATH}?backup">Use a backup code</Link.Root>
			{/if}
			<Link.Root href={LOGIN_PATH}>Back to login</Link.Root>
		</div>
	</form>
</AuthCard>
