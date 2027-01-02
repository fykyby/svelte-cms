<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { m } from '../../paraglide/messages.js';
	import type { MediaItem } from '../../core/media.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import ChosenMedia from '../media/ChosenMedia.svelte';
	import MediaPicker from '../media/MediaPicker.svelte';
	import PickerField from './PickerField.svelte';

	interface Props {
		kind: 'image' | 'file';
		label: string;
		/** Leaves out the text of the label. */
		hideLabel?: boolean;
		/** The file's id. Empty if none is chosen. */
		value: string;
		issues?: string[];
	}

	let { kind, label, hideLabel = false, value = $bindable(), issues }: Props = $props();

	const item = $derived(value ? await getMedia(value) : undefined);
	let dialog = $state.raw<'pick' | 'remove'>();
	const close = () => (dialog = undefined);
</script>

{#snippet buttons()}
	<Button.Root
		variant="ghost"
		size="sm"
		aria-invalid={issues?.length ? 'true' : undefined}
		onclick={() => (dialog = 'pick')}
	>
		{#if value}
			<PencilIcon data-icon="inline-start" /> {m.edit()}
		{:else}
			<PlusIcon data-icon="inline-start" /> {kind === 'image' ? m.choose_image() : m.choose_file()}
		{/if}
	</Button.Root>
	{#if item && kind === 'file'}
		<Button.Root variant="ghost" size="sm" href={item.url} download="">
			<DownloadIcon data-icon="inline-start" />
			{m.download()}
		</Button.Root>
	{/if}
	{#if value}
		<Button.Root variant="ghost" size="sm" onclick={() => (dialog = 'remove')}>
			<TrashIcon data-icon="inline-start" />
			{m.remove()}
		</Button.Root>
	{/if}
{/snippet}

{#snippet chosen()}
	<ChosenMedia id={value} {item} {kind} />
{/snippet}

<PickerField {label} {hideLabel} {issues} {buttons} value={value ? chosen : undefined} />

{#if dialog === 'pick'}
	<MediaPicker
		imagesOnly={kind === 'image'}
		current={value}
		onselect={(item: MediaItem) => (value = item.id)}
		onclose={close}
	/>
{:else if dialog === 'remove'}
	<ConfirmDialog
		title={kind === 'image' ? m.remove_the_image() : m.remove_the_file()}
		description={m.this_only_empties_the_field_the_media()}
		action={kind === 'image' ? m.remove_image() : m.remove_file()}
		destructive
		onconfirm={() => (value = '')}
		onclose={close}
	/>
{/if}
