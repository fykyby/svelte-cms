<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
		toast.success(m.visitor_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_visitor()}</Dialog.Title>
			<Dialog.Description>{m.changes_to_work_at_once({ name: visitor.name })}</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={update.fields.issues()} />
			<input {...update.fields.id.as('hidden', visitor.id)} />
			<FormField
				label={m.your_name()}
				autocomplete="off"
				{...update.fields.name.as('text', visitor.name)}
				issues={update.fields.name.issues()}
			/>
			<FormField
				label={m.email()}
				description={m.they_log_in_with_it_and_can()}
				autocomplete="off"
				{...update.fields.email.as('email', visitor.email)}
				issues={update.fields.email.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!update.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
