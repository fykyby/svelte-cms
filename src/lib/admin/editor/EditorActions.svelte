<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import SaveIcon from '@lucide/svelte/icons/save';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import type { Snippet } from 'svelte';
	import type { PreviewTarget } from '../../core/preview.js';
	import type { FocusTarget } from '../../core/search-focus.js';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import PageSeoDialog from '../seo/PageSeoDialog.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';

	interface Props {
		/** The id of the form that saves the draft. */
		form: string;
		saving: boolean;
		unsaved: boolean;
		/** Whether what is saved can go live. */
		publishable: boolean;
		/** Left out if there are no drafts. */
		onpublish?: () => void;
		/** Left out if it isn't live, or can't be unpublished. */
		onunpublish?: () => void;
		/** Left out if no page can show it. */
		preview?: PreviewTarget;
		/** Where visitors find it. Left out if it has no address. */
		livePath?: string;
		/** What search engines can find here. Left out if there is no such page. */
		seo?: FocusTarget;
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
		seo,
		onduplicate,
		children
	}: Props = $props();

	let showsSeo = $state(false);
</script>

<ToolbarButton
	label="Save"
	Icon={SaveIcon}
	type="submit"
	variant={onpublish ? undefined : 'default'}
	{form}
	loading={saving}
	disabled={!unsaved}
/>
{#if onpublish}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<ToolbarButton
		label="Publish"
		Icon={GlobeIcon}
		variant="default"
		disabled={unsaved || !publishable}
		onclick={onpublish}
	/>
{/if}
{#if onunpublish}
	<ToolbarButton label="Unpublish" Icon={GlobeOffIcon} onclick={onunpublish} />
{/if}
{#if preview}<PreviewButton target={preview} {unsaved} />{/if}
{#if livePath}
	<ToolbarButton label="Visit page" Icon={ExternalLinkIcon} href={livePath} target="_blank" />
{/if}
{#if seo}
	<!-- Phones have no room for it, but the preview and the page for search performance have the same. -->
	<span class="inline-flex max-sm:hidden">
		<ToolbarButton label="SEO" Icon={SearchCheckIcon} onclick={() => (showsSeo = true)} />
	</span>
{/if}
{#if onduplicate}
	<!-- Copies what is saved. Phones have no room for it, but the menus in the lists have it too. -->
	<span class="inline-flex max-sm:hidden">
		<ToolbarButton label="Duplicate" Icon={CopyIcon} disabled={unsaved} onclick={onduplicate} />
	</span>
{/if}
{@render children?.()}
{#if showsSeo && seo && preview}
	<PageSeoDialog target={seo} {preview} {livePath} onclose={() => (showsSeo = false)} />
{/if}
