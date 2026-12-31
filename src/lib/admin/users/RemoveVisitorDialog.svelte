<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { VisitorSummary } from '../../core/users.js';
	import { listVisitors, removeVisitor } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { visitor, onclose }: { visitor: VisitorSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = removeVisitor.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(listVisitors)) || !remove.result) return;
		toast.success('Account deleted');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete the account of {visitor.name}?</AlertDialog.Title>
			<AlertDialog.Description>
				{visitor.email} is logged out at once. Items in collections that belong to them stay, but no longer
				say whose they are. You can't undo this.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', visitor.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>Cancel</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					Delete account
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
