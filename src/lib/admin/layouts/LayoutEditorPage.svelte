<script lang="ts">
	import type { CmsConfig } from '../../core/config.js';
	import { getLayoutDraft } from '../../remote/admin-layouts.remote.js';
	import LayoutEditor from './LayoutEditor.svelte';

	let { config, name }: { config: CmsConfig; name: string } = $props();

	const layout = $derived(await getLayoutDraft(name));
</script>

{#key layout.name}
	<LayoutEditor {config} {layout} />
{/key}
