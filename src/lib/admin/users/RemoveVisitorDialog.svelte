<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { VisitorSummary } from '../../core/users.js';
	import { listVisitors, removeVisitor } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { visitor, onclose }: { visitor: VisitorSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = removeVisitor.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listVisitors)) || !remove.result) return;
		toast.success(m.account_deleted());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.delete_the_account_of({ name: visitor.name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.is_logged_out_at_once_items_and({ email: visitor.email })}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', visitor.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.delete_account()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
