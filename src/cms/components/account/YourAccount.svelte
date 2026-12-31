<script lang="ts">
	import { page } from '$app/state';
	import AccountSettings from './AccountSettings.svelte';
	import ConfirmEmailForm from './ConfirmEmailForm.svelte';

	/** From the link in the email. It also works for someone who isn't logged in on this device. */
	const token = $derived(page.url.searchParams.get('token'));
</script>

{#if token}
	<ConfirmEmailForm {token} />
{:else}
	<AccountSettings />
{/if}
