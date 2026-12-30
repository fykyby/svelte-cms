<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { UserSummary } from '../../core/users.js';
	import { listUsers, removeUser } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { user, onclose }: { user: UserSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = removeUser.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !remove.result) return;
		toast.success('User removed');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Remove {user.name}?</AlertDialog.Title>
			<AlertDialog.Description>
				{user.email} is logged out at once and can't log in again. The content they made stays.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', user.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Remove user
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
