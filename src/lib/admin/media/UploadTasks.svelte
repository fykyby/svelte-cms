<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import UploadTask from './UploadTask.svelte';
	import type { UploadQueue } from './upload-queue.svelte.js';

	interface Props {
		queue: UploadQueue;
		/** Called when every file was uploaded, and none failed. */
		onfinish?: () => void;
		onfailure?: (file: File) => void;
	}

	/** Sends the files of a queue. Uploading stops when this is removed from the page. */
	let { queue, onfinish, onfailure }: Props = $props();

	function finish(id: number) {
		queue.remove(id);
		if (!queue.uploads.length) onfinish?.();
	}

	function fail(id: number, file: File, message: string) {
		queue.fail(id, message);
		onfailure?.(file);
	}
</script>

<div role="status" class="sr-only">
	{#if queue.unfinished.length}{m.uploading_files({ count: queue.unfinished.length })}{/if}
</div>

{#each queue.active as { id, file, access } (id)}
	<UploadTask
		{file}
		{access}
		onsuccess={() => finish(id)}
		onfailure={(message: string) => fail(id, file, message)}
	/>
{/each}
