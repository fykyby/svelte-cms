<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { listUsers, listVisitors, removeTwoFactor } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		/** A user or a visitor. */
		account: { id: string; name?: string; email: string };
		/** The list that shows the account. */
		list: typeof listUsers | typeof listVisitors;
		onclose: () => void;
	}

	let { account, list, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const remove = removeTwoFactor.for(uid);

	const form = remove.enhance(async (form) => {
		if (!(await form.submit().updates(list)) || !remove.result) return;
		toast.success(m.two_factor_authentication_turned_off());
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{m.turn_off_two_factor_authentication_for({ name: account.name ?? '' })}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{m.can_then_log_in_with_only_their({ email: account.email })}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={remove.fields.issues()} />
			<input {...remove.fields.id.as('hidden', account.id)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!remove.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!remove.pending}>
					{m.turn_off()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
