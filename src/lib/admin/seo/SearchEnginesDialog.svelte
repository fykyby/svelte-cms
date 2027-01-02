<script lang="ts">
	import { Button, Dialog, Field, Switch, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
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
				? m.search_engines_can_list_the_site()
				: m.the_site_is_hidden_from_search_engines()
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
			<Dialog.Title>{m.search_engines()}</Dialog.Title>
			<Dialog.Description>
				{m.while_this_is_off_search_engines_are()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} bind:this={element} class="grid gap-6" novalidate>
			<FormAlerts issues={save.fields.allIssues()} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.indexed.as('checkbox').name} bind:checked={indexed} />
					<Field.Label>{m.show_the_site_in_search_engines()}</Field.Label>
				</div>
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

{#if confirming}
	<ConfirmDialog
		title={m.hide_the_site_from_search_engines()}
		description={m.they_will_remove_its_pages_from_their()}
		action={m.hide_site()}
		destructive
		onconfirm={hide}
		onclose={() => (confirming = false)}
	/>
{/if}
