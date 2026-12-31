<script lang="ts">
	import { Button, Dialog } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { findFieldIssues, readFields } from '../../core/fields.js';
	import { readSettings } from '../../core/settings.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FieldsForm from './FieldsForm.svelte';

	interface Props {
		/** What the block is called here. */
		label: string;
		definition: BlockDefinition;
		settings: Record<string, unknown>;
		/** Gets only what differs from the defaults. */
		onchange: (settings: Record<string, unknown>) => void;
		onclose: () => void;
	}

	/** Changes how a block looks in its place on the page. The changes are saved with the page. */
	let { label, definition, settings, onchange, onclose }: Props = $props();

	const uid = $props.id();
	const fields = $derived(definition.settings);
	let open = $state(true);
	let values = $state(untrack(() => readFields(fields, $state.snapshot(settings))));
	/** Mistakes show after the first try, not while someone is still typing. */
	let tried = $state(false);
	const issues = $derived(findFieldIssues(fields, values));
	const changed = $derived(Object.keys(readSettings(fields, values)).length > 0);

	function apply(event: SubmitEvent) {
		event.preventDefault();
		tried = true;
		// It can still be sent while it fades out.
		if (!open || Object.keys(issues).length) return;
		onchange(readSettings(fields, $state.snapshot(values)));
		open = false;
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Settings of {label}</Dialog.Title>
			<Dialog.Description>
				They are only for this place on this page, and go live when you publish it.
			</Dialog.Description>
		</Dialog.Header>
		<form id={uid} onsubmit={apply} class="flex flex-col cms-tall:min-h-0" novalidate>
			<DialogScroll>
				<FieldsForm {fields} bind:values issues={tried ? issues : {}} pairs />
			</DialogScroll>
		</form>
		<Dialog.Footer>
			{#if changed}
				<Button.Root variant="outline" onclick={() => (values = readFields(fields, {}))}>
					Reset
				</Button.Root>
			{/if}
			<Button.Root type="submit" form={uid}>Apply</Button.Root>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
