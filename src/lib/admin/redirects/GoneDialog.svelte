<script lang="ts">
	import { Button, Dialog, toast } from '@fykyby/svelte-ui';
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
		toast.success('Redirect created');
		open = false;
	});

	const mark = saveRedirect.for(`${uid}-gone`);
	const markForm = mark.preflight(saveRedirectSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listRedirects)) || !mark.result) return;
		toast.success('Marked as gone');
		open = false;
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class={type === 'permanent' ? 'sm:max-w-lg' : 'sm:max-w-md'}>
		<Dialog.Header>
			<Dialog.Title>Redirect the old path?</Dialog.Title>
			<Dialog.Description>
				<strong class="break-words">{from}</strong> leads nowhere now. A redirect sends visitors
				from old links and search results to another page.
				{#if type === 'temporary'}
					It stops working once something is live there again.
				{:else}
					If nothing takes its place, mark it as gone, so that search engines forget it sooner.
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
				label="To"
				description="A path such as /about, or a full address such as https://example.com."
				{...save.fields.to.as('text')}
				issues={save.fields.to.issues()}
			/>
			<Dialog.Footer>
				<Button.Root variant="outline" disabled={!!save.pending} onclick={() => (open = false)}>
					No redirect
				</Button.Root>
				{#if type === 'permanent'}
					<Button.Root
						type="submit"
						form="{uid}-gone"
						variant="outline"
						loading={!!mark.pending}
						disabled={!!save.pending}
					>
						Mark as gone
					</Button.Root>
				{/if}
				<Button.Root type="submit" loading={!!save.pending}>Create redirect</Button.Root>
			</Dialog.Footer>
		</form>
		<form {...markForm} id="{uid}-gone" hidden>
			<input {...mark.fields.from.as('hidden', from)} />
			<input {...mark.fields.type.as('hidden', 'gone')} />
		</form>
	</Dialog.Content>
</Dialog.Root>
