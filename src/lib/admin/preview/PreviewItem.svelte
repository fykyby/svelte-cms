<script lang="ts">
	import { DropdownMenu } from '@fykyby/svelte-ui';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import { m } from '../../paraglide/messages.js';
	import { previewPath } from '../../core/paths.js';
	import type { PreviewTarget } from '../../core/preview.js';

	interface Props {
		/**
		 * The query for the draft, which says where its preview is, or that alone if it is known. Looking that up for every row of a
		 * list would take long, so create it in the menu: then it only runs once the menu is open.
		 */
		draft: { readonly current?: { preview: PreviewTarget }; readonly error?: unknown };
	}

	/** A menu item that opens the draft in a new tab, or says why that isn't possible. */
	let { draft }: Props = $props();

	const target = $derived(draft.current?.preview);
	const path = $derived(target && 'path' in target ? target.path : undefined);
	const problem = $derived(
		target && 'problem' in target
			? target.problem
			: draft.error
				? m.the_preview_could_not_be_loaded()
				: undefined
	);
</script>

<!-- One element for all of it, so that the menu doesn't lose the focus once the path is known. -->
<DropdownMenu.Item disabled={path === undefined} class={problem && 'data-disabled:opacity-100'}>
	{#snippet child({ props })}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route -->
		<a {...props} href={path === undefined ? undefined : previewPath(path)} target="_blank">
			<EyeIcon class={problem && 'opacity-40'} />
			<span class="grid min-w-0 grid-cols-1">
				<span class={problem && 'opacity-40'}>{m.preview()}</span>
				{#if problem}<span class="text-footnote text-muted-foreground">{problem}</span>{/if}
			</span>
		</a>
	{/snippet}
</DropdownMenu.Item>
