<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { sharedBlockPath } from '../../core/paths.js';
	import { duplicateSharedBlockSchema, type SharedBlockInfo } from '../../core/shared-blocks.js';
	import { duplicateSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	/** `block` is the one to copy. */
	let { block, onclose }: { block: SharedBlockInfo; onclose: () => void } = $props();

	let open = $state(true);
	/** The id of the new block. */
	let created: string | undefined;

	const uid = $props.id();
	const duplicate = duplicateSharedBlock.for(uid);

	const form = duplicate.preflight(duplicateSharedBlockSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !duplicate.result) return;
		toast.success(m.shared_block_duplicated());
		created = duplicate.result.id;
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
			<Dialog.Title>{m.duplicate_label_2({ title: block.name })}</Dialog.Title>
			<Dialog.Description>
				{m.the_new_shared_block_gets_a_copy()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={duplicate.fields.issues()} />
			<input {...duplicate.fields.id.as('hidden', block.id)} />
			<FormField
				label={m.name()}
				{...duplicate.fields.name.as('text', m.copy_of({ name: block.name }))}
				issues={duplicate.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!duplicate.pending}>{m.duplicate_block()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
