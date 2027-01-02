<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { createSharedBlockSchema, type SharedBlockInfo } from '../../core/shared-blocks.js';
	import { createSharedBlock } from '../../remote/admin-shared-blocks.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The block on the page. Its content becomes the shared content. */
		block: { id: string; type: string; data: Record<string, unknown> };
		/** Gets the id of the block on the page, and the shared block made from it. */
		onshare: (id: string, shared: SharedBlockInfo) => void;
		onclose: () => void;
	}

	let { block, onshare, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const create = createSharedBlock.for(uid);

	const form = create.preflight(createSharedBlockSchema).enhance(async (form) => {
		// The page itself hasn't changed yet.
		if (!(await form.submit().updates()) || !create.result) return;
		toast.success(m.block_shared(), { description: m.save_the_page_to_use_it_here() });
		onshare(block.id, create.result);
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.share_block_title()}</Dialog.Title>
			<Dialog.Description>
				{m.you_can_then_add_it_to_other()}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={create.fields.issues()} />
			<input {...create.fields.type.as('hidden', block.type)} />
			<input {...create.fields.data.as('hidden', JSON.stringify(block.data))} />
			<FormField
				label={m.name()}
				{...create.fields.name.as('text')}
				issues={create.fields.name.issues()}
			/>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>{m.share_block_button()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
