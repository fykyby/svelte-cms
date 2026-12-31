<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { updateUserSchema, type UserSummary } from '../../core/users.js';
	import { listUsers, updateUser } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';
	import RoleField from './RoleField.svelte';

	let { user, onclose }: { user: UserSummary; onclose: () => void } = $props();

	let open = $state(true);
	let role = $state(untrack(() => user.role));

	const uid = $props.id();
	const update = updateUser.for(uid);

	const form = update.preflight(updateUserSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !update.result) return;
		toast.success('User saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Edit user</Dialog.Title>
			<Dialog.Description>Changes to {user.name} work at once.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={update.fields.issues()} />
			<input {...update.fields.id.as('hidden', user.id)} />
			<FormField
				label="Name"
				autocomplete="off"
				{...update.fields.name.as('text', user.name ?? '')}
				issues={update.fields.name.issues()}
			/>
			<FormField
				label="Email"
				description="They log in with it, and can use it to reset their password. Check it for typos."
				autocomplete="off"
				{...update.fields.email.as('email', user.email)}
				issues={update.fields.email.issues()}
			/>
			<RoleField
				name={update.fields.role.as('text').name}
				bind:value={role}
				issues={update.fields.role.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!update.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
