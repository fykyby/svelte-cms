<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import { m } from '../../paraglide/messages.js';
	import { previewPath } from '../../core/paths.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import ToolbarButton from '../ToolbarButton.svelte';

	interface Props {
		target: PreviewTarget;
		/** A preview shows what is saved, so it would look as if the changes were missing. */
		unsaved: boolean;
	}

	/** Opens the draft in a new tab, or says why that isn't possible. */
	let { target, unsaved }: Props = $props();

	const uid = $props.id();
	const problem = $derived(
		'problem' in target
			? target.problem
			: unsaved
				? m.save_your_changes_to_preview_them()
				: undefined
	);
</script>

{#if 'path' in target && !unsaved}
	<ToolbarButton
		label={m.preview()}
		Icon={EyeIcon}
		href={previewPath(target.path)}
		target="_blank"
	/>
{:else}
	<!-- Around the button, as one that is disabled shows no title. -->
	<span title={problem} class="inline-flex">
		<ToolbarButton label={m.preview()} Icon={EyeIcon} disabled aria-describedby={uid} />
		<span id={uid} class="sr-only">{problem}</span>
	</span>
{/if}
