<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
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
		toast.success(m.shared_block_created());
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
			<Dialog.Title>{m.new_shared_block_title()}</Dialog.Title>
			<Dialog.Description>
				{m.the_content_of_this_block_is_the({ label: getLabel(block) })}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts
				issues={[...(create.fields.issues() ?? []), ...(create.fields.type.issues() ?? [])]}
			/>
			<input {...create.fields.type.as('hidden', block.name)} />
			<FormField
				label={m.name()}
				{...create.fields.name.as('text')}
				issues={create.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>{m.create_block()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
