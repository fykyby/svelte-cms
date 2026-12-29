<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import { ADMIN_PATH } from '../../core/paths.js';
	import { confirmEmail } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import AuthCard from './AuthCard.svelte';

	const uid = $props.id();
	const confirm = confirmEmail.for(uid);

	const token = $derived(page.url.searchParams.get('token') ?? '');
</script>

{#if confirm.result}
	<AuthCard title="Email changed" description="From now on, log in with your new email.">
		<Button.Root href={ADMIN_PATH} class="w-full">Continue</Button.Root>
	</AuthCard>
{:else}
	<!-- Opening the link isn't enough, as mail scanners do that too. -->
	<AuthCard title="Confirm your new email" description="It then replaces the one you log in with.">
		<form {...confirm} class="grid gap-6">
			<FormAlerts issues={confirm.fields.issues()} />
			<input {...confirm.fields._token.as('hidden', token)} />
			<Button.Root type="submit" loading={!!confirm.pending}>Confirm email</Button.Root>
		</form>
	</AuthCard>
{/if}
