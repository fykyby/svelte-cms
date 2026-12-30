<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import type { UserSummary } from '../../core/users.js';
	import { listUsers, renewInvitation } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import InvitationSent from './InvitationSent.svelte';

	let { invited, onclose }: { invited: UserSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const renew = renewInvitation.for(uid);

	const form = renew.enhance(async (form) => {
		await form.submit().updates(listUsers);
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		{#if renew.result}
			<InvitationSent sent={renew.result} ondone={() => (open = false)} />
		{:else}
			<Dialog.Header>
				<Dialog.Title>Send a new link?</Dialog.Title>
				<Dialog.Description>
					The link that {invited.email} got before stops working.
				</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6">
				<FormAlerts issues={renew.fields.issues()} />
				<input {...renew.fields.id.as('hidden', invited.id)} />
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!renew.pending}>Send new link</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
