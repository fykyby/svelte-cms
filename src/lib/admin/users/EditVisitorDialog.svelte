<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { updateVisitorSchema, type VisitorSummary } from '../../core/users.js';
	import { listVisitors, updateVisitor } from '../../remote/admin-users.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { visitor, onclose }: { visitor: VisitorSummary; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const update = updateVisitor.for(uid);

	const form = update.preflight(updateVisitorSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listVisitors)) || !update.result) return;
		toast.success('Visitor saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Edit Visitor</Dialog.Title>
			<Dialog.Description>Changes to {visitor.name} work at once.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={update.fields.issues()} />
			<input {...update.fields.id.as('hidden', visitor.id)} />
			<FormField
				label="Name"
				autocomplete="off"
				{...update.fields.name.as('text', visitor.name)}
				issues={update.fields.name.issues()}
			/>
			<FormField
				label="Email"
				description="They log in with it, and can use it to reset their password. Check it for typos."
				autocomplete="off"
				{...update.fields.email.as('email', visitor.email)}
				issues={update.fields.email.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!update.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
