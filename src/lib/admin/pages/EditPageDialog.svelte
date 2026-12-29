<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import type { CmsConfig } from '../../core/config.js';
	import { editPageSchema, type PageSummary } from '../../core/page-settings.js';
	import { editPage } from '../../remote/admin-pages.remote.js';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		page: PageSummary;
		onclose: () => void;
	}

	let { config, page, onclose }: Props = $props();

	const edit = editPage.for(untrack(() => page.id));

	const form = edit.preflight(editPageSchema).enhance(async (form) => {
		if (!(await form.submit()) || !edit.result) return;
		toast.success('Settings saved');
		onclose();
	});
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Page settings</Dialog.Title>
			<Dialog.Description>
				Apart from the path, changes go live when you publish the page.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<input {...edit.fields.id.as('hidden', page.id)} />
			<PageFields fields={edit.fields} {config} {page} />
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!edit.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
