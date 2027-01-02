<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { m } from '../../paraglide/messages.js';
	import { getPublicCollections, type CmsConfig } from '../../core/config.js';
	import type { PageListQuery } from '../../core/page-lists.js';
	import { createPageSchema } from '../../core/page-settings.js';
	import { editorPath } from '../../core/paths.js';
	import { createPage } from '../../remote/admin-pages.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import CollectionField from './CollectionField.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import PageFields from './PageFields.svelte';

	interface Props {
		config: CmsConfig;
		/** What the list shows, for the way back. */
		list: PageListQuery;
		onclose: () => void;
	}

	let { config, list, onclose }: Props = $props();

	let open = $state(true);
	let collection = $state<string | null>(null);
	/** The id of the new page. */
	let created: string | undefined;

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const create = createPage.for(uid);

	const form = create.preflight(createPageSchema).enhance(async (form) => {
		if (!(await form.submit()) || !create.result) return;
		toast.success(m.page_created());
		created = create.result.id;
		open = false;
	});

	function finish() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (created) void goto(editorPath(created, list));
		else onclose();
	}
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && finish()}>
	<Dialog.Content class="flex flex-col sm:max-w-3xl">
		<Dialog.Header>
			<Dialog.Title>{m.new_page_title()}</Dialog.Title>
			<Dialog.Description>{m.visitors_cant_see_it_until_you_publish()}</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			<FormAlerts issues={create.fields.issues()} />
			<DialogScroll>
				{#if getPublicCollections(config).length}
					<CollectionField field={create.fields.collection} {config} bind:collection />
				{/if}
				<PageFields {collection} fields={create.fields} {config} />
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!create.pending}>{m.create_page()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
