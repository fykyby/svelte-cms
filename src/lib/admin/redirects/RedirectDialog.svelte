<script lang="ts">
	import { Alert, Button, Dialog, Field, Label, RadioGroup, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { m } from '../../paraglide/messages.js';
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
		permanent: m.the_old_path_is_gone_for_good(),
		temporary: m.the_old_path_will_be_back_search(),
		gone: m.the_old_path_is_gone_for_good_and()
	};

	// Each time the dialog opens, it gets a form without old values or errors.
	const uid = $props.id();
	const save = saveRedirect.for(uid);

	const form = save.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !save.result) return;
		toast.success(redirect ? m.redirect_saved() : m.redirect_created());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="flex flex-col sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{redirect ? m.edit_redirect() : m.new_redirect_title()}</Dialog.Title>
			<Dialog.Description>{m.it_works_as_soon_as_you_save()}</Dialog.Description>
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
					<Field.Label>{m.type()}</Field.Label>
					<RadioGroup.Root name={save.fields.type.as('text').name} bind:value={type}>
						{#each REDIRECT_TYPES as value (value)}
							<div class="flex items-center gap-2">
								<RadioGroup.Item {value} id="{uid}-{value}" />
								<Label.Root for="{uid}-{value}">{REDIRECT_LABELS[value]()}</Label.Root>
							</div>
						{/each}
					</RadioGroup.Root>
					<Field.Description>
						{HELP[type]}
					</Field.Description>
					<Field.Error errors={save.fields.type.issues()?.map(({ message }) => message)} />
				</Field.Root>
				<FormField
					label={m.from_path()}
					description={m.a_path_on_this_site_without_a()}
					{...save.fields.from.as('text', redirect?.from)}
					issues={save.fields.from.issues()}
				/>
				{#if type !== 'gone'}
					<FormField
						label={m.to()}
						description={m.a_path_such_as_about_or_a_full()}
						{...save.fields.to.as('text', redirect?.to ?? undefined)}
						issues={save.fields.to.issues()}
					/>
				{/if}
			</DialogScroll>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!save.pending}>
					{redirect ? m.save() : m.create_redirect()}
				</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
