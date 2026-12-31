<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { findFieldIssues, readFields } from '../../core/fields.js';
	import { LOCATIONS_FIELDS, type StoredLocation } from '../../core/locations.js';
	import { saveLocations } from '../../remote/admin-site-settings.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FieldsForm from '../editor/FieldsForm.svelte';
	import { showMistakes, submitDraft } from '../editor/submit-draft.js';

	let { current, onclose }: { current: StoredLocation[]; onclose: () => void } = $props();

	let open = $state(true);
	let element = $state<HTMLFormElement>();
	let values = $state(
		untrack(() => readFields(LOCATIONS_FIELDS, { locations: $state.snapshot(current) }))
	);
	/** Mistakes show after the first try, not while someone is still typing. */
	let tried = $state(false);
	const issues = $derived(findFieldIssues(LOCATIONS_FIELDS, values));

	const uid = $props.id();
	const save = saveLocations.for(uid);

	const form = save.enhance(async (form) => {
		tried = true;
		if (Object.keys(issues).length) return showMistakes(() => element);
		if (!(await submitDraft(form)) || !save.result) return;
		toast.success('Locations saved');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Locations</Dialog.Title>
			<Dialog.Description>
				Where customers can come, and when. Search engines get them with the home page. How visitors
				see them is up to the site's code.
			</Dialog.Description>
		</Dialog.Header>
		<form
			{...form}
			bind:this={element}
			class="flex flex-col gap-(--card-padding) cms-tall:min-h-0"
			novalidate
		>
			<input {...save.fields.locations.as('hidden', JSON.stringify(values.locations))} />
			<DialogScroll>
				<FieldsForm fields={LOCATIONS_FIELDS} bind:values issues={tried ? issues : {}} />
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
