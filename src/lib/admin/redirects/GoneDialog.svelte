<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
	import MarkedText from '../MarkedText.svelte';
	import { m } from '../../paraglide/messages.js';
	import { saveRedirectSchema, type RedirectType } from '../../core/redirects.js';
	import { listRedirects, saveRedirect } from '../../remote/admin-redirects.remote.js';
	import FormAlerts from '../FormAlerts.svelte';
	import FormField from '../FormField.svelte';

	interface Props {
		/** The path that leads nowhere now. */
		from: string;
		/** `temporary` for what may be back. */
		type: RedirectType;
		onclose: () => void;
	}

	/** Offers a redirect after a live page or item was unpublished or deleted. */
	let { from, type, onclose }: Props = $props();

	let open = $state(true);

	const uid = $props.id();
	const save = saveRedirect.for(uid);

	const form = save.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !save.result) return;
		toast.success(m.redirect_created());
		open = false;
	});

	const mark = saveRedirect.for(`${uid}-gone`);
	const markForm = mark.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !mark.result) return;
		toast.success(m.marked_as_gone());
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class={type === 'permanent' ? 'sm:max-w-lg' : 'sm:max-w-md'}>
		<Dialog.Header>
			<Dialog.Title>{m.redirect_the_old_path()}</Dialog.Title>
			<Dialog.Description>
				<MarkedText text={m.path_leads_nowhere_now({ from })}>
					{#snippet children(part: string)}<strong class="break-words">{part}</strong>{/snippet}
				</MarkedText>
				{#if type === 'temporary'}
					{m.it_stops_working_once_something_is_live()}
				{:else}
					{m.if_nothing_takes_its_place_mark_it()}
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts
				issues={[
					...(save.fields.issues() ?? []),
					...(save.fields.from.issues() ?? []),
					...(mark.fields.allIssues() ?? [])
				]}
			/>
			<input {...save.fields.from.as('hidden', from)} />
			<input {...save.fields.type.as('hidden', type)} />
			<FormField
				label={m.to()}
				description={m.a_path_such_as_about_or_a()}
				{...save.fields.to.as('text')}
				issues={save.fields.to.issues()}
			/>
			<Dialog.Footer>
				<Button.Root variant="outline" disabled={!!save.pending} onclick={() => (open = false)}>
					{m.no_redirect()}
				</Button.Root>
				{#if type === 'permanent'}
					<Button.Root
						type="submit"
						form="{uid}-gone"
						variant="outline"
						loading={!!mark.pending}
						disabled={!!save.pending}
					>
						{m.mark_as_gone()}
					</Button.Root>
				{/if}
				<Button.Root type="submit" loading={!!save.pending}>{m.create_redirect()}</Button.Root>
			</Dialog.Footer>
		</form>
		<form {...markForm} id="{uid}-gone" hidden>
			<input {...mark.fields.from.as('hidden', from)} />
			<input {...mark.fields.type.as('hidden', 'gone')} />
		</form>
	</Dialog.Content>
</Dialog.Root>
