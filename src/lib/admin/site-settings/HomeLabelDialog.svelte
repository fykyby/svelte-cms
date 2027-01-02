<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { DEFAULT_HOME_LABEL, saveHomeLabelSchema } from '../../core/site-settings.js';
	import { saveHomeLabel } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { current, onclose }: { current: string; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const save = saveHomeLabel.for(uid);

	const form = save.preflight(saveHomeLabelSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success(m.breadcrumbs_saved());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.breadcrumbs()}</Dialog.Title>
			<Dialog.Description>
				{m.the_way_from_the_home_page_to()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<FormField
				label={m.name_of_the_home_page()}
				description={m.empty_for({ defaultHomeLabel: DEFAULT_HOME_LABEL })}
				{...save.fields.label.as('text', current)}
				issues={save.fields.label.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
