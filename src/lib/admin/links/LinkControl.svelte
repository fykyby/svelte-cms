<script lang="ts">
	import { Button, Input, Link } from '@fykyby/svelte-ui';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { tick } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { readLinkTarget, toLink } from '../../core/links.js';
	import { editorPath, itemEditorPath } from '../../core/paths.js';
	import { getLinkTarget } from '../../remote/admin-links.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import PickerField from '../editor/PickerField.svelte';
	import StatusBadge from '../StatusBadge.svelte';
	import LinkPicker from './LinkPicker.svelte';

	interface Props {
		label: string;
		/** Leaves out the text of the label. */
		hideLabel?: boolean;
		/** The link as it is saved: to a page or item, or an address. Empty if there is none. */
		value: string;
		issues?: string[];
		/** Called with the title of the page or item that was chosen. */
		onchoose?: (title: string) => void;
	}

	/** Chooses a page or an item to link to. Any other address can be typed instead. */
	let { label, hideLabel = false, value = $bindable(), issues, onchoose }: Props = $props();

	const target = $derived(readLinkTarget(value));
	/** Stays the same while someone types what comes after the path. */
	const page = $derived(target && toLink({ kind: target.kind, id: target.id }));
	const summary = $derived(page ? await getLinkTarget(page) : undefined);
	const noun = $derived(target?.kind ?? 'page');

	/** Keeps the input for an address while there is nothing in it. */
	let typing = $state(false);
	const isTyped = $derived(!target && (typing || value !== ''));
	let input = $state<HTMLInputElement | null>(null);

	let dialog = $state.raw<'pick' | 'remove'>();
	const close = () => (dialog = undefined);

	async function typeAddress() {
		typing = true;
		await tick();
		input?.focus();
	}

	function use(link: string, title: string) {
		value = link;
		typing = false;
		onchoose?.(title);
	}
</script>

{#snippet buttons()}
	<Button.Root
		variant="ghost"
		size="sm"
		aria-invalid={issues?.length && !isTyped && !target ? 'true' : undefined}
		aria-label={target ? m.edit_label({ label }) : m.choose_page_for({ label })}
		onclick={() => (dialog = 'pick')}
	>
		{#if target}
			<PencilIcon data-icon="inline-start" /> {m.edit()}
		{:else}
			<FileTextIcon data-icon="inline-start" /> {m.choose_page()}
		{/if}
	</Button.Root>
	{#if target}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-label={m.remove_named({ label })}
			onclick={() => (dialog = 'remove')}
		>
			<TrashIcon data-icon="inline-start" />
			{m.remove()}
		</Button.Root>
	{:else if !isTyped}
		<Button.Root
			variant="ghost"
			size="sm"
			aria-label={m.enter_address_for({ label })}
			onclick={typeAddress}
		>
			<PencilIcon data-icon="inline-start" />
			{m.enter_address()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet chosen()}
	<div class="flex min-w-0 items-center gap-3 p-4 text-subhead">
		{#if target && summary}
			<span class="grid min-w-0 grid-cols-1 gap-1">
				<Link.Root
					href={summary.collection
						? itemEditorPath(summary.collection, target.id)
						: editorPath(target.id, { search: '', page: 1 })}
					variant="subtle"
					class="truncate"
				>
					{summary.title}
				</Link.Root>
				<span class="truncate text-footnote text-muted-foreground">
					{summary.path ?? m.visitors_cant_open_it_yet()}
				</span>
			</span>
			<!-- Visitors don't get the link until it leads somewhere. -->
			{#if !summary.isLive}<StatusBadge status="draft" />{/if}
		{:else}
			<span class="text-muted-foreground">{m.this_target_was_deleted({ noun })}</span>
		{/if}
	</div>
{/snippet}

{#snippet address()}
	<Input.Root
		bind:ref={input}
		bind:value
		oninput={() => (typing = true)}
		aria-label={m.address_label({ label })}
		aria-invalid={issues?.length ? 'true' : undefined}
		placeholder={m.address_example()}
	/>
{/snippet}

{#snippet suffix()}
	<Input.Root
		bind:value={
			() => target?.suffix ?? '',
			(suffix) => target && (value = toLink({ ...target, suffix: suffix.trim() }))
		}
		aria-label={m.end_of_the_address({ label })}
		aria-invalid={issues?.length ? 'true' : undefined}
		placeholder={m.address_end_example()}
	/>
{/snippet}

<PickerField
	{label}
	{hideLabel}
	{issues}
	{buttons}
	value={target ? chosen : undefined}
	below={target ? suffix : isTyped ? address : undefined}
/>

{#if dialog === 'pick'}
	<LinkPicker current={value} onselect={use} onclose={close} />
{:else if dialog === 'remove'}
	<ConfirmDialog
		title={m.remove_the_link()}
		description={m.this_only_empties_the_field_target({ noun })}
		action={m.remove_link()}
		destructive
		onconfirm={() => (value = '')}
		onclose={close}
	/>
{/if}
