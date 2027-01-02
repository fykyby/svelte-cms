<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import {
		MEDIA_ACCESS,
		MEDIA_ALTS,
		MEDIA_TYPES,
		MEDIA_USAGES,
		type MediaType,
		type MediaView
	} from '../../core/media.js';
	import { getAccess } from '../access.js';
	import FilterMenu from '../FilterMenu.svelte';

	interface Props {
		view: MediaView;
		/** Only the type, to choose a file. The others are for looking after the library. */
		typeOnly?: boolean;
		onchange: (changes: Partial<MediaView>) => void;
	}

	/** One menu for each thing that files can be filtered by. */
	let { view, typeOnly = false, onchange }: Props = $props();

	const access = getAccess();
	const toOptions = <T extends string>(labels: Record<T, () => string>) =>
		(Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value]() }));
</script>

<FilterMenu
	label={m.type()}
	value={view.type}
	options={toOptions(MEDIA_TYPES)}
	onchange={(type: MediaType | undefined) => onchange({ type })}
/>
{#if !typeOnly}
	<FilterMenu
		label={m.usage()}
		value={view.usage}
		options={toOptions(MEDIA_USAGES)}
		onchange={(usage: MediaView['usage']) => onchange({ usage })}
	/>
	<FilterMenu
		label={m.access()}
		value={view.access}
		options={toOptions(MEDIA_ACCESS).filter(
			({ value }) => value !== 'private' || access.can('private-media.view')
		)}
		onchange={(access: MediaView['access']) => onchange({ access })}
	/>
	<FilterMenu
		label={m.alt_text()}
		value={view.alt}
		options={toOptions(MEDIA_ALTS)}
		onchange={(alt: MediaView['alt']) => onchange({ alt })}
	/>
{/if}
{#if view.type || view.usage || view.access || view.alt}
	<Button.Root
		variant="ghost"
		size="sm"
		onclick={() =>
			onchange({ type: undefined, usage: undefined, access: undefined, alt: undefined })}
	>
		{m.clear_filters()}
	</Button.Root>
{/if}
