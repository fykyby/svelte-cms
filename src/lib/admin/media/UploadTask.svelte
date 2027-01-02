<script lang="ts">
	import { onMount } from 'svelte';
	import type { MediaAccess } from '../../core/media.js';
	import { listMedia, uploadMedia } from '../../remote/admin-media.remote.js';

	interface Props {
		file: File;
		/** Who can open it. Left out for a replacement, which is like the old file. */
		access?: MediaAccess;
		/** The id of the file that this one takes the place of. */
		replaces?: string;
		onsuccess: () => void;
		onfailure: (message: string) => void;
	}

	let { file, access, replaces, onsuccess, onfailure }: Props = $props();

	const uid = $props.id();
	const upload = uploadMedia.for(uid);
	let element: HTMLFormElement;
	let input: HTMLInputElement;

	const form = upload.enhance(async (form) => {
		try {
			if (!(await form.submit().updates(listMedia))) {
				onfailure(form.fields.allIssues()?.[0]?.message ?? 'The file could not be uploaded');
			} else if (upload.result) onsuccess();
		} catch (error) {
			onfailure(
				(error as { status?: number }).status === 413
					? 'The file is too large for the server. Its BODY_SIZE_LIMIT has to be raised to allow it.'
					: 'The file could not be uploaded'
			);
		}
	});

	// Every file is a request of its own, so that one that fails doesn't stop the others.
	onMount(() => {
		const transfer = new DataTransfer();
		transfer.items.add(file);
		input.files = transfer.files;
		element.requestSubmit();
	});
</script>

<form {...form} bind:this={element} enctype="multipart/form-data" hidden>
	{#if replaces}<input {...upload.fields.replaces.as('hidden', replaces)} />{/if}
	{#if access}<input {...upload.fields.access.as('hidden', access)} />{/if}
	<input {...upload.fields.file.as('file')} bind:this={input} />
</form>
