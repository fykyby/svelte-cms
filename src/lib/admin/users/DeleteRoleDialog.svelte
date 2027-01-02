<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { Role } from '../../core/roles.js';
	import { deleteRole } from '../../remote/admin-roles.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { role, onclose }: { role: Role; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = deleteRole.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit()) || !remove.result) return;
		toast.success(m.role_deleted());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.delete_the_role({ name: role.name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.this_cant_be_undone_it_only_works()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', role.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.delete_role()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
