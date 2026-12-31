<script lang="ts">
	import { Link } from '@fykyby/svelte-ui';
	import { readLinkTarget, toLink } from '../../core/links.js';
	import { editorPath, itemEditorPath } from '../../core/paths.js';
	import { getLinkTarget } from '../../remote/admin-links.remote.js';

	/** As it is saved: to a page or item, or an address. */
	let { value }: { value: string } = $props();

	const target = $derived(readLinkTarget(value));
	const summary = $derived(
		target && (await getLinkTarget(toLink({ kind: target.kind, id: target.id })))
	);
</script>

{#if target && summary}
	<Link.Root
		href={summary.collection
			? itemEditorPath(summary.collection, target.id)
			: editorPath(target.id, { search: '', page: 1 })}
	>
		{summary.title}
	</Link.Root>
	{target.suffix}
{:else if target}
	<span class="text-muted-foreground">This {target.kind} was deleted.</span>
{:else}
	<!-- Not a link, as a visitor may have typed it. -->
	{value}
{/if}
