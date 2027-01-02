<script lang="ts" generics="Content">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import { untrack, type Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { DraftResult } from '../../core/revisions.js';
	import FormAlerts from '../FormAlerts.svelte';
	import type { DiscardOptions, DraftForm } from './submit-draft.js';

	interface Props extends DiscardOptions<Content> {
		/** What the draft is of. */
		name: string;
		discard: {
			enhance: (callback: (form: DraftForm) => Promise<void>) => object;
			fields: {
				revision: { as: (type: 'hidden', value: number) => object };
				allIssues: DraftForm['fields']['allIssues'];
			};
			readonly result?: DraftResult<Content>;
			readonly pending: number;
		};
		/** The hidden input that says whose draft it is. */
		children: Snippet;
	}

	/** Asks before the draft of an editor goes back to what is live. */
	let { name, discard, revision, onnewer, ondiscard, onclose, children }: Props = $props();

	let open = $state(true);

	const form = untrack(() => discard).enhance(async (form) => {
		if (!(await form.submit()) || !discard.result) return;
		const { newer } = discard.result;
		if (newer) {
			open = false;
			return onnewer(newer);
		}
		try {
			await ondiscard();
			toast.success(m.draft_discarded());
		} catch {
			toast.error(m.the_live_version_could_not_be_loaded(), { description: m.reload_the_page() });
		}
		open = false;
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.discard_the_draft_of({ name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.everything_goes_back_to_what_visitors_see()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form {...form} class="grid gap-6">
			<FormAlerts issues={discard.fields.allIssues()} />
			{@render children()}
			<input {...discard.fields.revision.as('hidden', revision)} />
			<AlertDialog.Footer>
				<AlertDialog.Cancel disabled={!!discard.pending}>{m.cancel()}</AlertDialog.Cancel>
				<Button.Root type="submit" variant="destructive" loading={!!discard.pending}>
					{m.discard_draft()}
				</Button.Root>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
