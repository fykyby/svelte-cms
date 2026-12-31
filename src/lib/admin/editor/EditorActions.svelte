<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import SaveIcon from '@lucide/svelte/icons/save';
	import type { Snippet } from 'svelte';
	import type { PreviewTarget } from '../../core/preview.js';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';

	interface Props {
		/** The id of the form that saves the draft. */
		form: string;
		saving: boolean;
		unsaved: boolean;
		/** Whether what is saved can go live. */
		publishable: boolean;
		onpublish: () => void;
		/** Left out if it isn't live, or can't be unpublished. */
		onunpublish?: () => void;
		preview: PreviewTarget;
		/** Where visitors find it. Left out if it has no address. */
		livePath?: string;
		/** Left out if there can't be another one. */
		onduplicate?: () => void;
		/** Buttons for what isn't part of the draft, such as Settings and Delete. */
		children?: Snippet;
	}

	/** The buttons of an editor: first for the draft, then to look at it, then for all the rest. */
	let {
		form,
		saving,
		unsaved,
		publishable,
		onpublish,
		onunpublish,
		preview,
		livePath,
		onduplicate,
		children
	}: Props = $props();
</script>

<ToolbarButton
	label="Save"
	Icon={SaveIcon}
	type="submit"
	{form}
	loading={saving}
	disabled={!unsaved}
/>
<!-- Publishes what is saved, so that it never puts something live by surprise. -->
<ToolbarButton
	label="Publish"
	Icon={GlobeIcon}
	variant="default"
	disabled={unsaved || !publishable}
	onclick={onpublish}
/>
{#if onunpublish}
	<ToolbarButton label="Unpublish" Icon={GlobeOffIcon} onclick={onunpublish} />
{/if}
<PreviewButton target={preview} {unsaved} />
{#if livePath}
	<ToolbarButton label="Visit page" Icon={ExternalLinkIcon} href={livePath} target="_blank" />
{/if}
{#if onduplicate}
	<!-- Copies what is saved. Without a label, so that all buttons fit in one row. Phones have no room
	     for it at all, but the menus in the lists have it too. -->
	<Button.Root
		variant="outline"
		size="icon"
		aria-label="Duplicate"
		title="Duplicate"
		class="max-sm:hidden"
		disabled={unsaved}
		onclick={onduplicate}
	>
		<CopyIcon />
	</Button.Root>
{/if}
{@render children?.()}
