<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { inviteUserSchema, type UserRole } from '../../core/users.js';
	import { inviteUser, listUsers } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import InvitationSent from './InvitationSent.svelte';
	import RoleField from './RoleField.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);
	let role = $state<UserRole>('editor');

	const uid = $props.id();
	const invite = inviteUser.for(uid);

	const form = invite.preflight(inviteUserSchema).enhance(async (form) => {
		await form.submit().updates(listUsers);
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		{#if invite.result}
			<InvitationSent sent={invite.result} ondone={() => (open = false)} />
		{:else}
			<Dialog.Header>
				<Dialog.Title>Invite user</Dialog.Title>
				<Dialog.Description>
					They get a link to choose their own name and password.
				</Dialog.Description>
			</Dialog.Header>
			<form {...form} class="grid gap-6" novalidate>
				<FormAlerts issues={invite.fields.issues()} />
				<FormField
					label="Email"
					autocomplete="off"
					{...invite.fields.email.as('email')}
					issues={invite.fields.email.issues()}
				/>
				<RoleField
					name={invite.fields.role.as('text').name}
					bind:value={role}
					issues={invite.fields.role.issues()}
				/>
				<Dialog.Footer>
					<Button.Root type="submit" loading={!!invite.pending}>Invite</Button.Root>
				</Dialog.Footer>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
