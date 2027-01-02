<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { renameSharedBlockSchema, type SharedBlockInfo } from '../../core/shared-blocks.js';
	import { listSharedBlocks, renameSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	let { block, onclose }: { block: SharedBlockInfo; onclose: () => void } = $props();

	let open = $state(true);

	const uid = $props.id();
	const rename = renameSharedBlock.for(uid);

	const form = rename.preflight(renameSharedBlockSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listSharedBlocks)) || !rename.result) return;
		toast.success(m.shared_block_renamed());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.rename_shared_block()}</Dialog.Title>
			<Dialog.Description>{m.visitors_never_see_the_name()}</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={rename.fields.issues()} />
			<input {...rename.fields.id.as('hidden', block.id)} />
			<FormField
				label={m.name()}
				{...rename.fields.name.as('text', block.name)}
				issues={rename.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!rename.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
