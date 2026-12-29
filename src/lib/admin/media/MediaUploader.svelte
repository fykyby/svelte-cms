<script lang="ts">
	import { Button, FileUpload, Spinner } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import XIcon from '@lucide/svelte/icons/x';
	import { formatBytes, IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../../core/media.js';
	import UploadTask from './UploadTask.svelte';

	let { imagesOnly }: { imagesOnly: boolean } = $props();

	interface Upload {
		id: number;
		file: File;
		error?: string;
	}

	/** Converting images is hard work for the server, so the others wait. */
	const AT_ONCE = 2;

	let nextId = 0;
	let uploads = $state.raw<Upload[]>([]);
	/** Only for the drop area, which would list them a second time. */
	let chosen = $state.raw<File[]>([]);

	const unfinished = $derived(uploads.filter(({ error }) => !error));
	const active = $derived(unfinished.slice(0, AT_ONCE));

	function add(files: File[], error?: string) {
		uploads = [...uploads, ...files.map((file) => ({ id: nextId++, file, error }))];
		chosen = [];
	}

	const remove = (id: number) => (uploads = uploads.filter((upload) => upload.id !== id));
	const fail = (id: number, error: string) =>
		(uploads = uploads.map((upload) => (upload.id === id ? { ...upload, error } : upload)));

	const rejection = (file: File) =>
		file.size > MAX_UPLOAD_BYTES
			? `Use a file of up to ${formatBytes(MAX_UPLOAD_BYTES)}`
			: 'Use a JPEG, PNG, WebP, AVIF or TIFF image';
</script>

<div class="grid grid-cols-1 gap-3">
	<FileUpload.Root
		bind:files={chosen}
		multiple
		accept={imagesOnly ? IMAGE_TYPES.join(',') : undefined}
		maxSize={MAX_UPLOAD_BYTES}
		label="Drop {imagesOnly ? 'images' : 'files'} here, or click to choose"
		description="{imagesOnly
			? 'JPEG, PNG, WebP, AVIF or TIFF'
			: 'Images and any other files'}, up to {formatBytes(MAX_UPLOAD_BYTES)} each"
		onAccept={(files: File[]) => add(files)}
		onReject={(files: File[]) => files.forEach((file) => add([file], rejection(file)))}
	/>

	<div role="status" class="sr-only">
		{#if unfinished.length}Uploading {unfinished.length} files{/if}
	</div>

	{#if uploads.length}
		<ul class="grid grid-cols-1 gap-2" aria-label="Uploads">
			{#each uploads as { id, file, error } (id)}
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
							aria-label="Dismiss {file.name}"
							onclick={() => remove(id)}
						>
							<XIcon />
						</Button.Root>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#each active as { id, file } (id)}
	<UploadTask
		{file}
		onsuccess={() => remove(id)}
		onfailure={(message: string) => fail(id, message)}
	/>
{/each}
