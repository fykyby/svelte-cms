<script lang="ts">
	import { Link } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { readLinkTarget, toLink } from '../../core/links.js';
	import { editorPath, itemEditorPath } from '../../core/paths.js';
	import { getLinkTarget } from '../../remote/admin-links.remote.js';

	/** As it is saved, to a page or item. */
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
	<span class="text-muted-foreground">{m.this_target_was_deleted({ noun: target.kind })}</span>
{/if}
