<script lang="ts">
	import type { CmsConfig } from '../../core/config.js';
	import { getSharedBlockDraft } from '../../remote/admin-shared-blocks.remote.js';
	import SharedBlockEditor from './SharedBlockEditor.svelte';

	let { config, id }: { config: CmsConfig; id: string } = $props();

	const block = $derived(await getSharedBlockDraft(id));
</script>

{#key block.id}
	<SharedBlockEditor {config} {block} />
{/key}
