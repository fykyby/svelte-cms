<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { changeRoleSchema, type UserSummary } from '../../core/users.js';
	import { changeRole, listUsers } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import RoleField from './RoleField.svelte';

	let { user, onclose }: { user: UserSummary; onclose: () => void } = $props();

	let open = $state(true);
	let role = $state(untrack(() => user.role));

	const uid = $props.id();
	const change = changeRole.for(uid);

	const form = change.preflight(changeRoleSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !change.result) return;
		toast.success('Role changed');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Change role</Dialog.Title>
			<Dialog.Description>What {user.name} can do changes at once.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={change.fields.issues()} />
			<input {...change.fields.id.as('hidden', user.id)} />
			<RoleField
				name={change.fields.role.as('text').name}
				bind:value={role}
				issues={change.fields.role.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!change.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
