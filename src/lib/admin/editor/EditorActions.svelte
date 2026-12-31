<script lang="ts">
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import SaveIcon from '@lucide/svelte/icons/save';
	import type { Snippet } from 'svelte';
	import type { PreviewTarget } from '../../core/preview.js';
	import { hasSearchConsole } from '../../remote/admin-search.remote.js';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import PageSearchDialog from '../search/PageSearchDialog.svelte';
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

	let showsSearch = $state(false);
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
	{#if await hasSearchConsole()}
		<!-- Phones have no room for it, but the page for search performance has the same. -->
		<span class="inline-flex max-sm:hidden">
			<ToolbarButton label="In Google" Icon={ChartLineIcon} onclick={() => (showsSearch = true)} />
		</span>
	{/if}
{/if}
{#if onduplicate}
	<!-- Copies what is saved. Phones have no room for it, but the menus in the lists have it too. -->
	<span class="inline-flex max-sm:hidden">
		<ToolbarButton label="Duplicate" Icon={CopyIcon} disabled={unsaved} onclick={onduplicate} />
	</span>
{/if}
{@render children?.()}
{#if showsSearch && livePath}
	<PageSearchDialog path={livePath} onclose={() => (showsSearch = false)} />
{/if}
