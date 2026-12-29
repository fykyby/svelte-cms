<script lang="ts">
	import { Alert, Button, CopyButton, Dialog, Field, Textarea, toast } from '@fykyby/svelte-ui';
	import {
		formatBytes,
		getExtension,
		updateMediaSchema,
		type MediaItem
	} from '../../core/media.js';
	import { listMedia, updateMedia } from '../../remote/admin-media.remote.js';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import FormField from '../FormField.svelte';

	interface Props {
		item: MediaItem;
		onclose: () => void;
		ondelete: () => void;
	}

	let { item, onclose, ondelete }: Props = $props();

	const uid = $props.id();
	const update = updateMedia.for(uid);

	const form = update.preflight(updateMediaSchema).enhance(async (form) => {
		if (!(await form.submit().updates(listMedia)) || !update.result) return;
		toast.success(item.image ? 'Image saved' : 'File saved');
		onclose();
	});
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{item.image ? 'Image' : 'File'}</Dialog.Title>
			<Dialog.Description>
				{#if item.image}
					{item.image.width} × {item.image.height}, {formatBytes(item.size)} for all sizes
				{:else}
					{getExtension(item).toUpperCase() || 'File'}, {formatBytes(item.size)}
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		{#if item.image}
			<img
				src={item.image.src}
				srcset={item.image.srcset}
				sizes="(min-width: 640px) 400px, 100vw"
				alt={item.image.alt}
				class="max-h-64 w-full rounded-card bg-fill object-contain"
			/>
		{:else}
			<div class="flex flex-wrap gap-2">
				<Button.Root variant="outline" size="sm" href={item.url} download>
					<DownloadIcon data-icon="inline-start" /> Download
				</Button.Root>
				<CopyButton.Root value={new URL(item.url, location.href).href} variant="outline" size="sm">
					Copy link
				</CopyButton.Root>
			</div>
		{/if}
		<form {...form} class="grid gap-6" novalidate>
			{#each update.fields.issues() ?? [] as { message } (message)}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Title>{message}</Alert.Title>
				</Alert.Root>
			{/each}
			<input {...update.fields.id.as('hidden', item.id)} />
			<FormField
				label="Name"
				description={item.image
					? 'Only shown here, to find the image.'
					: 'Can be shown on the site, next to the link.'}
				{...update.fields.name.as('text', item.name)}
				issues={update.fields.name.issues()}
			/>
			{#if item.image}
				<Field.Root>
					<Field.Label>Alt text</Field.Label>
					<Textarea.Root {...update.fields.alt.as('text', item.image.alt)} />
					<Field.Description>
						Describes the image to people who can't see it, and to search engines. Leave it empty if
						the image is only decoration.
					</Field.Description>
					<Field.Error errors={update.fields.alt.issues()?.map(({ message }) => message)} />
				</Field.Root>
			{/if}
			<Dialog.Footer>
				<Button.Root variant="outline" onclick={ondelete}>Delete</Button.Root>
				<Button.Root type="submit" loading={!!update.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
