<script lang="ts">
	import { Button, Field } from '@fykyby/svelte-ui';
	import FileIcon from '@lucide/svelte/icons/file';
	import ImageIcon from '@lucide/svelte/icons/image';
	import type { MediaItem } from '../../core/media.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import ConfirmDialog from '../ConfirmDialog.svelte';
	import MediaPicker from '../media/MediaPicker.svelte';
	import MediaThumbnail from '../media/MediaThumbnail.svelte';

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
	const Icon = $derived(kind === 'image' ? ImageIcon : FileIcon);
	let dialog = $state.raw<'pick' | 'remove'>();
	const close = () => (dialog = undefined);
</script>

<Field.Root role="group" aria-label={label}>
	{#if !hideLabel}<span class="text-subhead font-medium">{label}</span>{/if}
	<div class="flex items-center gap-4">
		{#if item}
			<MediaThumbnail {item} sizes="96px" class="size-24 shrink-0 rounded-card border" />
		{:else}
			<div
				class="flex size-24 shrink-0 items-center justify-center rounded-card border bg-fill text-muted-foreground"
			>
				<Icon class="size-6" />
			</div>
		{/if}
		<div class="grid min-w-0 grid-cols-1 gap-2">
			{#if item}
				<span class="truncate text-subhead">{item.name}</span>
			{:else if value}
				<span class="text-subhead text-muted-foreground">This {kind} was deleted.</span>
			{/if}
			<div class="flex flex-wrap gap-2">
				<Button.Root
					variant="outline"
					size="sm"
					aria-invalid={issues?.length ? 'true' : undefined}
					onclick={() => (dialog = 'pick')}
				>
					{value ? 'Change' : `Choose ${kind}`}
				</Button.Root>
				{#if value}
					<Button.Root variant="ghost" size="sm" onclick={() => (dialog = 'remove')}>
						Remove
					</Button.Root>
				{/if}
			</div>
		</div>
	</div>
	<Field.Error errors={issues} />
</Field.Root>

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
