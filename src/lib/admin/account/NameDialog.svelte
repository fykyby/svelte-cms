<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { changeNameSchema } from '../../core/credentials.js';
	import { changeName } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { name, onclose }: { name: string; onclose: () => void } = $props();

	let open = $state(true);

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const change = changeName.for(uid);

	const form = change.preflight(changeNameSchema).enhance(async (form) => {
		if (!(await form.submit()) || !change.result) return;
		toast.success(m.name_changed());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_name_title()}</Dialog.Title>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={change.fields.issues()} />
			<FormField
				label={m.your_name()}
				autocomplete="name"
				{...change.fields.name.as('text', name)}
				issues={change.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!change.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
