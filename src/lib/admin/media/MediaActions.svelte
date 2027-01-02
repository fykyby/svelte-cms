<script lang="ts">
	import { Button, CopyButton, toast, Tooltip } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import ReplaceIcon from '@lucide/svelte/icons/replace';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { describeUploadLimit, IMAGE_TYPES, type MediaItem } from '../../core/media.js';
	import { getUploadOptions } from '../../remote/admin-media.remote.js';
	import { getAccess } from '../access.js';
	import UploadTask from './UploadTask.svelte';

	let { item, ondelete }: { item: MediaItem; ondelete: () => void } = $props();

	const access = getAccess();
	const { limit } = $derived(await getUploadOptions());
	let input: HTMLInputElement;
	let replacement = $state.raw<File>();

	function replace() {
		const file = input.files?.[0];
		// Choosing the same file again has to be a change, too.
		input.value = '';
		if (!file) return;
		if (file.size > limit) {
			toast.error(describeUploadLimit(limit));
		} else replacement = file;
	}

	function finish() {
		replacement = undefined;
		toast.success(item.image ? m.image_replaced() : m.file_replaced());
	}

	function fail(message: string) {
		replacement = undefined;
		toast.error(message);
	}
</script>

{#snippet action(label: string, Icon: Component, attributes: Record<string, unknown>)}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<Button.Root
					{...props}
					{...attributes}
					variant="ghost"
					size="icon-sm"
					aria-label="{label} {item.name}"
				>
					<Icon />
				</Button.Root>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content>{label}</Tooltip.Content>
	</Tooltip.Root>
{/snippet}

<div class="flex flex-wrap justify-between">
	{@render action(m.download(), DownloadIcon, { href: item.url, download: '' })}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<CopyButton.Root
					{...props}
					value={new URL(item.url, page.url.href).href}
					size="icon-sm"
					aria-label={m.copy_link_to({ name: item.name })}
				/>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content>{m.copy_link()}</Tooltip.Content>
	</Tooltip.Root>
	{#if access.can('media.publish')}
		{@render action(m.replace(), ReplaceIcon, {
			loading: !!replacement,
			onclick: () => input.click()
		})}
	{/if}
	{#if access.can('media.delete')}
		{@render action(m.delete_(), TrashIcon, { onclick: ondelete })}
	{/if}
</div>

<input
	bind:this={input}
	type="file"
	accept={item.image ? IMAGE_TYPES.join(',') : undefined}
	aria-label={m.replacement_for({ name: item.name })}
	onchange={replace}
	hidden
/>
{#if replacement}
	<UploadTask file={replacement} replaces={item.id} onsuccess={finish} onfailure={fail} />
{/if}
