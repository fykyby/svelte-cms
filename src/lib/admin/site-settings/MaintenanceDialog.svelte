<script lang="ts">
	import { Button, Dialog, Field, Switch, Textarea, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { saveMaintenanceSchema, type MaintenanceSettings } from '../../core/site-settings.js';
	import { saveMaintenance } from '../../remote/admin-site-settings.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { current, onclose }: { current: MaintenanceSettings; onclose: () => void } = $props();

	let open = $state(true);
	let enabled = $state(untrack(() => current.enabled));
	let confirming = $state(false);
	let confirmed = false;
	let element: HTMLFormElement;

	const uid = $props.id();
	const save = saveMaintenance.for(uid);

	const form = save.preflight(saveMaintenanceSchema).enhance(async (form) => {
		if (enabled && !current.enabled && !confirmed) {
			confirming = true;
			return;
		}
		confirmed = false;
		const wasEnabled = current.enabled;
		if (!(await form.submit()) || !save.result) return;

		if (save.result.enabled === wasEnabled) toast.success(m.maintenance_message_saved());
		else toast.success(wasEnabled ? m.the_site_is_back() : m.the_site_is_in_maintenance());
		open = false;
	});

	function turnOn() {
		confirmed = true;
		element.requestSubmit();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{m.maintenance_mode_title()}</Dialog.Title>
			<Dialog.Description>
				{m.visitors_get_this_message_instead_of_every()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} bind:this={element} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.enabled.as('checkbox').name} bind:checked={enabled} />
					<Field.Label>{m.enable_maintenance_mode()}</Field.Label>
				</div>
			</Field.Root>
			<FormField
				label={m.title()}
				{...save.fields.title.as('text', current.title)}
				issues={save.fields.title.issues()}
			/>
			<Field.Root>
				<Field.Label>{m.text_of_link()}</Field.Label>
				<Textarea.Root {...save.fields.text.as('text', current.text)} />
				<Field.Error errors={save.fields.text.issues()?.map(({ message }) => message)} />
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

{#if confirming}
	<ConfirmDialog
		title={m.turn_on_maintenance_mode()}
		description={m.visitors_cant_see_any_page_of_the()}
		action={m.turn_on()}
		destructive
		onconfirm={turnOn}
		onclose={() => (confirming = false)}
	/>
{/if}
