<script lang="ts">
	import type { CmsConfig } from '../../core/config.js';
	import { getPageDraft } from '../../remote/admin-pages.remote.js';
	import PageEditor from './PageEditor.svelte';

	let { config, id }: { config: CmsConfig; id: string } = $props();

	const page = $derived(await getPageDraft(id));
</script>

{#key page.id}
	<PageEditor {config} {page} />
{/key}
