<script lang="ts">
	import { AlertDialog, Button, toast } from '@fykyby/svelte-ui';
	import type { RemoteForm, RemoteQueryUpdate } from '$app/server';
	import { untrack, type Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { BulkFailure, BulkResult } from '../../core/bulk.js';
	import type { MediaAccess } from '../../core/media.js';
	import DialogScroll from '../DialogScroll.svelte';
	import FormAlerts from '../FormAlerts.svelte';
	import {
		count,
		type AccessAction,
		type BulkAction,
		type Noun,
		type SearchAction
	} from './bulk-action.js';
	import type { Selection } from './selection.svelte.js';

	interface Props {
		action: BulkAction | SearchAction | AccessAction;
		/** The rows to change. */
		rows: { id: string; name: string }[];
		noun: Noun;
		remote: RemoteForm<{ ids: string; access?: MediaAccess }, BulkResult>;
		/** The query of the table. */
		list: RemoteQueryUpdate;
		/** Afterwards, only the rows that were refused are still selected. */
		selection: Selection<{ id: string }>;
		/** What will happen. */
		children: Snippet;
		/** Chooses who can open them. Gets the name of its field. */
		access?: Snippet<[name: string]>;
		onclose: () => void;
	}

	/** Asks before several rows are changed at once, and says what is wrong with those that weren't. */
	let { action, rows, noun, remote, list, selection, children, access, onclose }: Props = $props();

	/** How each action is asked for and reported. */
	const TEXTS = {
		publish: {
			title: m.bulk_publish_title,
			button: m.bulk_publish_button,
			done: m.bulk_publish_done,
			failed: m.bulk_publish_failed
		},
		unpublish: {
			title: m.bulk_unpublish_title,
			button: m.bulk_unpublish_button,
			done: m.bulk_unpublish_done,
			failed: m.bulk_unpublish_failed
		},
		show: {
			title: m.bulk_show_title,
			button: m.bulk_show_button,
			done: m.bulk_show_done,
			failed: m.bulk_show_failed
		},
		hide: {
			title: m.bulk_hide_title,
			button: m.bulk_hide_button,
			done: m.bulk_hide_done,
			failed: m.bulk_hide_failed
		},
		access: {
			title: m.bulk_access_title,
			button: m.bulk_access_button,
			done: m.bulk_access_done,
			failed: m.bulk_access_failed
		},
		delete: {
			title: m.bulk_delete_title,
			button: m.bulk_delete_button,
			done: m.bulk_delete_done,
			failed: m.bulk_delete_failed
		}
	};

	let open = $state(true);
	let cancel = $state<HTMLElement | null>(null);
	let failed = $state.raw<BulkFailure[]>([]);

	const texts = $derived(TEXTS[action]);
	const toCount = (number: number) => ({ count: number, rows: count(number, noun) });
	const names = $derived(new Map(rows.map(({ id, name }) => [id, name])));

	const uid = $props.id();
	const change = untrack(() => remote).for(uid);

	const form = change.enhance(async (form) => {
		if (!(await form.submit().updates(list)) || !change.result) return;
		const { result } = change;

		selection.only(result.failed.map(({ id }) => id));
		if (result.done.length) toast.success(texts.done(toCount(result.done.length)));
		if (result.failed.length) {
			failed = result.failed;
		} else {
			open = false;
		}
	});

	// The button that had the focus is gone, and this one is disabled until the form is done.
	$effect(() => {
		if (failed.length && !change.pending) cancel?.focus();
	});
</script>

<AlertDialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			{#if failed.length}
				<AlertDialog.Title>{texts.failed(toCount(failed.length))}</AlertDialog.Title>
				<AlertDialog.Description>
					{m.still_selected({ count: failed.length })}
				</AlertDialog.Description>
			{:else}
				<AlertDialog.Title>{texts.title(toCount(rows.length))}</AlertDialog.Title>
				<AlertDialog.Description>{@render children()}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		{#if failed.length}
			<DialogScroll flush class="max-h-80 overflow-y-auto">
				<div role="alert">
					<ul class="divide-y">
						{#each failed as { id, message } (id)}
							<li class="grid gap-1 px-(--card-padding) py-4 text-subhead wrap-anywhere">
								<span class="font-medium">{names.get(id)}</span>
								<span class="text-destructive-text">{message}</span>
							</li>
						{/each}
					</ul>
				</div>
			</DialogScroll>
		{/if}
		<form {...form} class="grid gap-6">
			<FormAlerts issues={change.fields.allIssues()} />
			<input {...change.fields.ids.as('hidden', JSON.stringify(rows.map(({ id }) => id)))} />
			{#if !failed.length}{@render access?.(change.fields.access.as('text').name)}{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel bind:ref={cancel} disabled={!!change.pending}>
					{failed.length ? m.close() : m.cancel()}
				</AlertDialog.Cancel>
				{#if !failed.length}
					<Button.Root
						type="submit"
						variant={action === 'delete' ? 'destructive' : 'default'}
						loading={!!change.pending}
					>
						{texts.button(toCount(rows.length))}
					</Button.Root>
				{/if}
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
