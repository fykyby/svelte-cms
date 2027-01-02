<script lang="ts">
	import { Button, FileUpload, Spinner } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import XIcon from '@lucide/svelte/icons/x';
	import { m } from '../../paraglide/messages.js';
	import { describeUploadLimit, formatBytes, IMAGE_TYPES } from '../../core/media.js';
	import { getUploadOptions } from '../../remote/admin-media.remote.js';
	import AccessSelect from './AccessSelect.svelte';
	import type { UploadQueue } from './upload-queue.svelte.js';

	interface Props {
		queue: UploadQueue;
		imagesOnly?: boolean;
		/** Lets editors choose who can open the files. */
		withAccess?: boolean;
	}

	/** Where files are dropped or chosen, and the list of those that are on their way. */
	let { queue, imagesOnly = false, withAccess = false }: Props = $props();

	const { limit } = $derived(await getUploadOptions());

	/** Only for the drop area, which would list them a second time. */
	let chosen = $state.raw<File[]>([]);

	function add(files: File[], error?: string) {
		queue.add(files, error);
		chosen = [];
	}

	const rejection = (file: File) =>
		file.size > limit ? describeUploadLimit(limit) : m.use_a_jpeg_png_webp_avif_or();
</script>

<div class="grid grid-cols-1 gap-3">
	{#if withAccess}<AccessSelect bind:value={queue.access} />{/if}
	<FileUpload.Root
		bind:files={chosen}
		multiple
		accept={imagesOnly ? IMAGE_TYPES.join(',') : undefined}
		maxSize={limit}
		label={imagesOnly ? m.drop_images_here() : m.drop_files_here()}
		description={imagesOnly
			? m.image_types_up_to({ size: formatBytes(limit) })
			: m.any_files_up_to({ size: formatBytes(limit) })}
		onAccept={(files: File[]) => add(files)}
		onReject={(files: File[]) => files.forEach((file) => add([file], rejection(file)))}
	/>

	{#if queue.uploads.length}
		<!-- Many files must not push the rest of a dialog out of view. -->
		<ul class="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto p-px" aria-label={m.uploads()}>
			{#each queue.uploads as { id, file, error } (id)}
				<li
					class="flex min-h-10 items-center gap-3 rounded-field glass-thin py-1 pr-1.5 pl-4 text-subhead"
				>
					{#if error}
						<CircleAlertIcon class="size-4 shrink-0 text-destructive-text" />
					{:else}
						<Spinner.Root label="" class="size-4 shrink-0" />
					{/if}
					<div class="min-w-0 flex-1">
						<div class="truncate">{file.name}</div>
						{#if error}<div role="alert" class="text-footnote text-destructive-text">
								{error}
							</div>{/if}
					</div>
					{#if error}
						<Button.Root
							variant="ghost"
							size="icon-sm"
							aria-label={m.dismiss({ name: file.name })}
							onclick={() => queue.remove(id)}
						>
							<XIcon />
						</Button.Root>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
