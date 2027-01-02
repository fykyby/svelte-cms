<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import GlobeOffIcon from '@lucide/svelte/icons/globe-off';
	import SaveIcon from '@lucide/svelte/icons/save';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import type { Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import type { PreviewTarget } from '../../core/preview.js';
	import PreviewButton from '../preview/PreviewButton.svelte';
	import ToolbarButton from '../ToolbarButton.svelte';

	interface Props {
		/** The id of the form that saves the draft. Left out if the role can't change it. */
		form?: string;
		saving: boolean;
		unsaved: boolean;
		/** Whether what is saved can go live. */
		publishable: boolean;
		/** Left out if there are no drafts, or the role can't publish. */
		onpublish?: () => void;
		/** Goes back to what is live. Left out if nothing is. */
		ondiscard?: () => void;
		/** Left out if it isn't live, or can't be unpublished. */
		onunpublish?: () => void;
		/** Left out if no page can show it. */
		preview?: PreviewTarget;
		/** Where visitors find it. Left out if it has no address. */
		livePath?: string;
		/** Opens and closes the panel for SEO. Left out if search engines can't find anything here. */
		onseo?: () => void;
		seoOpen?: boolean;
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
		ondiscard,
		onunpublish,
		preview,
		livePath,
		onseo,
		seoOpen = false,
		onduplicate,
		children
	}: Props = $props();
</script>

{#if form}
	<ToolbarButton
		label={m.save()}
		Icon={SaveIcon}
		type="submit"
		variant={onpublish ? undefined : 'default'}
		{form}
		loading={saving}
		disabled={!unsaved}
	/>
{/if}
{#if onpublish}
	<!-- Publishes what is saved, so that it never puts something live by surprise. -->
	<ToolbarButton
		label={m.publish()}
		Icon={GlobeIcon}
		variant="default"
		disabled={unsaved || !publishable}
		onclick={onpublish}
	/>
{/if}
{#if ondiscard}
	<ToolbarButton
		label={m.discard_draft()}
		Icon={UndoIcon}
		disabled={saving || (!unsaved && !publishable)}
		onclick={ondiscard}
	/>
{/if}
{#if onunpublish}
	<ToolbarButton label={m.unpublish()} Icon={GlobeOffIcon} onclick={onunpublish} />
{/if}
{#if preview}<PreviewButton target={preview} {unsaved} />{/if}
{#if livePath}
	<!-- Phones have little room for buttons, and the menus in the lists have this one too. -->
	<span class="inline-flex max-sm:hidden">
		<ToolbarButton label={m.visit_page()} Icon={ExternalLinkIcon} href={livePath} target="_blank" />
	</span>
{/if}
{#if onseo}
	<ToolbarButton
		label={m.seo()}
		Icon={SearchCheckIcon}
		variant={seoOpen ? 'secondary' : undefined}
		aria-pressed={seoOpen}
		onclick={onseo}
	/>
{/if}
{#if onduplicate}
	<!-- Copies what is saved. On phones, it is only in the menus of the lists, like the one before. -->
	<span class="inline-flex max-sm:hidden">
		<ToolbarButton
			label={m.duplicate_label()}
			Icon={CopyIcon}
			disabled={unsaved}
			onclick={onduplicate}
		/>
	</span>
{/if}
{@render children?.()}
