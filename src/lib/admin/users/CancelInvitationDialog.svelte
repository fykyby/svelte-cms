<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import type { UserSummary } from '../../core/users.js';
	import { cancelInvitation, listUsers } from '../../remote/admin-users.remote.js';

	let { invited, onclose }: { invited: UserSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const cancel = cancelInvitation.for(uid);

	const form = cancel.enhance(async (form) => {
		if (!(await form.submit().updates(listUsers)) || !cancel.result) return;
		toast.success(m.invitation_canceled());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.cancel_this_invitation()}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.the_link_that_got_stops_working({ email: invited.email })}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form}>
			<input {...cancel.fields.id.as('hidden', invited.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!cancel.pending}>{m.keep()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!cancel.pending}>
					{m.cancel_invitation()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
