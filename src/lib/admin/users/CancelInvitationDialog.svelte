<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { UserSummary } from '../../core/users.js';
	import { cancelInvitation, listUsers } from '../../remote/admin-users.remote.js';

	let { invited, onclose }: { invited: UserSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const cancel = cancelInvitation.for(uid);

	const form = cancel.enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !cancel.result) return;
		toast.success('Invitation canceled');
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Cancel this invitation?</AlertDialog.Title>
			<AlertDialog.Description>
				The link that {invited.email} got stops working.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...cancel.fields.id.as('hidden', invited.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!cancel.pending}>Keep</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!cancel.pending}>
					Cancel invitation
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
