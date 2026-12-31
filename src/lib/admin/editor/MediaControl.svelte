<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ReplaceIcon from '@lucide/svelte/icons/replace';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { MediaItem } from '../../core/media.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import MediaDetails from '../media/MediaDetails.svelte';
	import MediaPicker from '../media/MediaPicker.svelte';
	import MediaThumbnail from '../media/MediaThumbnail.svelte';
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
			<ReplaceIcon data-icon="inline-start" /> Change
		{:else}
			<PlusIcon data-icon="inline-start" /> Choose {kind}
		{/if}
	</Button.Root>
	{#if item && kind === 'file'}
		<Button.Root variant="ghost" size="sm" href={item.url} download="">
			<DownloadIcon data-icon="inline-start" /> Download
		</Button.Root>
	{/if}
	{#if value}
		<Button.Root variant="ghost" size="sm" onclick={() => (dialog = 'remove')}>
			<TrashIcon data-icon="inline-start" /> Remove
		</Button.Root>
	{/if}
{/snippet}

{#snippet chosen()}
	{#if item}
		<div class="flex min-w-0 items-center gap-4 p-4">
			<MediaThumbnail {item} sizes="64px" class="size-16 shrink-0 rounded-item" />
			<div class="grid min-w-0 grid-cols-1 gap-2">
				<span class="truncate text-subhead">{item.name}</span>
				<MediaDetails {item} />
			</div>
		</div>
	{:else}
		<p class="p-4 text-subhead text-muted-foreground">This {kind} was deleted.</p>
	{/if}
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
		title="Remove the {kind}?"
		description="This only empties the field. The media library doesn't change."
		action="Remove {kind}"
		destructive
		onconfirm={() => (value = '')}
		onclose={close}
	/>
{/if}
