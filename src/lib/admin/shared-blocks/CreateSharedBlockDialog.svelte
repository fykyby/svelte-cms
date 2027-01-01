<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import type { BlockDefinition } from '../../core/definitions.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import { createSharedBlockSchema } from '../../core/shared-blocks.js';
	import { createSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { block, onclose }: { block: BlockDefinition; onclose: () => void } = $props();

	let open = $state(true);
	/** The id of the new block. */
	let created: string | undefined;

	const uid = $props.id();
	const create = createSharedBlock.for(uid);

	const form = create.preflight(createSharedBlockSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !create.result) return;
		toast.success('Shared block created');
		created = create.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(sharedBlockPath(created));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>New Shared Block</Dialog.Title>
			<Dialog.Description>
				The content of this “{block.label}” block is the same on every page you add it to. Visitors
				never see its name.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts
				issues={[...(create.fields.issues() ?? []), ...(create.fields.type.issues() ?? [])]}
			/>
			<input {...create.fields.type.as('hidden', block.name)} />
			<FormField
				label="Name"
				{...create.fields.name.as('text')}
				issues={create.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>Create block</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
