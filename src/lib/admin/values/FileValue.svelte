<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import { m } from '../../paraglide/messages.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import PickerField from '../editor/PickerField.svelte';
	import ChosenMedia from '../media/ChosenMedia.svelte';

	let { id, kind, label }: { id: string; kind: 'image' | 'file'; label: string } = $props();

	const item = $derived(await getMedia(id));
</script>

{#snippet download()}
	<Button.Root variant="ghost" size="sm" href={item?.url} download="">
		<DownloadIcon data-icon="inline-start" />
		{m.download()}
	</Button.Root>
{/snippet}

{#snippet value()}<ChosenMedia {id} {item} {kind} />{/snippet}

<PickerField {label} buttons={item && kind === 'file' ? download : undefined} {value} />
