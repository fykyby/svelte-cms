<script lang="ts">
	import { Button, Dialog, Field, Switch, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { saveIndexedSchema } from '../../core/site-settings.js';
	import { saveIndexed } from '../../remote/admin-site-settings.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import FormAlerts from '../FormAlerts.svelte';

	let { current, onclose }: { current: boolean; onclose: () => void } = $props();

	let open = $state(true);
	let indexed = $state(untrack(() => current));
	let confirming = $state(false);
	let confirmed = false;
	let element: HTMLFormElement;

	const uid = $props.id();
	const save = saveIndexed.for(uid);

	const form = save.preflight(saveIndexedSchema).enhance(async (form) => {
		if (!indexed && current && !confirmed) {
			confirming = true;
			return;
		}
		confirmed = false;
		if (!(await form.submit()) || !save.result) return;

		toast.success(
			save.result.indexed
				? 'Search engines can list the site'
				: 'The site is hidden from search engines'
		);
		open = false;
	});

	function hide() {
		confirmed = true;
		element.requestSubmit();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Search engines</Dialog.Title>
			<Dialog.Description>
				While this is off, search engines are asked not to list any page, whatever its own settings
				say. Visitors can still open the site.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} bind:this={element} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.indexed.as('checkbox').name} bind:checked={indexed} />
					<Field.Label>Show the site in search engines</Field.Label>
				</div>
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

{#if confirming}
	<ConfirmDialog
		title="Hide the site from search engines?"
		description="They will remove its pages from their results over time. Getting them back can take weeks."
		action="Hide site"
		destructive
		onconfirm={hide}
		onclose={() => (confirming = false)}
	/>
{/if}
