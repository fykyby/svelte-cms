<script lang="ts">
	import { Button, Dialog, Field, Switch, Textarea, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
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

		if (save.result.enabled === wasEnabled) toast.success('Maintenance message saved');
		else toast.success(wasEnabled ? 'The site is back' : 'The site is in maintenance');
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
			<Dialog.Title>Maintenance Mode</Dialog.Title>
			<Dialog.Description>
				Visitors get this message instead of every page. The admin panel and previews keep working.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} bind:this={element} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.issues()} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.enabled.as('checkbox').name} bind:checked={enabled} />
					<Field.Label>Show the message instead of the site</Field.Label>
				</div>
			</Field.Root>
			<FormField
				label="Title"
				{...save.fields.title.as('text', current.title)}
				issues={save.fields.title.issues()}
			/>
			<Field.Root>
				<Field.Label>Text</Field.Label>
				<Textarea.Root {...save.fields.text.as('text', current.text)} />
				<Field.Error errors={save.fields.text.issues()?.map(({ message }) => message)} />
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

{#if confirming}
	<ConfirmDialog
		title="Turn on maintenance mode?"
		description="Visitors can't see any page of the site until you turn it off again."
		action="Turn on"
		destructive
		onconfirm={turnOn}
		onclose={() => (confirming = false)}
	/>
{/if}
