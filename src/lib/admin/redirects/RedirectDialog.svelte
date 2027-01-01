<script lang="ts">
	import { Alert, Button, Dialog, Field, Label, RadioGroup, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import {
		REDIRECT_LABELS,
		REDIRECT_TYPES,
		saveRedirectSchema,
		type RedirectSummary,
		type RedirectType
	} from '../../core/redirects.js';
	import { listRedirects, saveRedirect } from '../../remote/admin-redirects.remote.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The one to change. Without it, the dialog creates a redirect. */
		redirect?: RedirectSummary;
		onclose: () => void;
	}

	let { redirect, onclose }: Props = $props();

	let open = $state(true);
	let type = $state<RedirectType>(untrack(() => redirect?.type ?? 'permanent'));

	const HELP: Record<RedirectType, string> = {
		permanent: 'The old path is gone for good. Search engines show the new one instead.',
		temporary: 'The old path will be back. Search engines keep showing it.',
		gone: 'The old path is gone for good, and nothing takes its place. Search engines forget it.'
	};

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const save = saveRedirect.for(uid);

	const form = save.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !save.result) return;
		toast.success(redirect ? 'Redirect saved' : 'Redirect created');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{redirect ? 'Edit Redirect' : 'New Redirect'}</Dialog.Title>
			<Dialog.Description>It works as soon as you save it.</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="flex flex-col gap-(--card-padding) cms-tall:min-h-0" novalidate>
			{#each save.fields.issues() ?? [] as { message } (message)}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Title>{message}</Alert.Title>
				</Alert.Root>
			{/each}
			{#if redirect}<input {...save.fields.redirectId.as('hidden', redirect.id)} />{/if}
			<DialogScroll>
				<Field.Root>
					<Field.Label>Type</Field.Label>
					<RadioGroup.Root name={save.fields.type.as('text').name} bind:value={type}>
						{#each REDIRECT_TYPES as value (value)}
							<div class="flex items-center gap-2">
								<RadioGroup.Item {value} id="{uid}-{value}" />
								<Label.Root for="{uid}-{value}">{REDIRECT_LABELS[value]}</Label.Root>
							</div>
						{/each}
					</RadioGroup.Root>
					<Field.Description>
						{HELP[type]}
					</Field.Description>
					<Field.Error errors={save.fields.type.issues()?.map(({ message }) => message)} />
				</Field.Root>
				<FormField
					label="From"
					description="A path on this site without a live page, such as /old-page. End it with /* for everything below it, or with something like ?p=123 for old addresses that have it."
					{...save.fields.from.as('text', redirect?.from)}
					issues={save.fields.from.issues()}
				/>
				{#if type !== 'gone'}
					<FormField
						label="To"
						description="A path such as /about, or a full address such as https://example.com. If both end with /*, the rest of the path stays."
						{...save.fields.to.as('text', redirect?.to ?? undefined)}
						issues={save.fields.to.issues()}
					/>
				{/if}
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>
					{redirect ? 'Save' : 'Create redirect'}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
