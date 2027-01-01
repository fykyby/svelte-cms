<script lang="ts">
	import { StatCard } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import FilePenIcon from '@lucide/svelte/icons/file-pen';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import type { ContentCount } from '../../core/dashboard.js';

	let { counts }: { counts: ContentCount[] } = $props();

	/** What is in private collections can't be published, so it isn't waiting for that either. */
	const published = $derived(counts.filter(({ isPrivate }) => !isPrivate));
	const add = (list: ContentCount[], key: 'total' | 'draft' | 'changed') =>
		list.reduce((sum, count) => sum + count[key], 0);

	const live = $derived(
		(['page', 'item'] as const).map((kind) => {
			const list = published.filter((count) => count.kind === kind);
			const total = add(list, 'total');
			return { value: (total - add(list, 'draft')).toLocaleString(), total };
		})
	);
</script>

<div class="grid grid-cols-2 gap-6 @3xl:grid-cols-4">
	<StatCard.Root
		label="Live pages"
		value={live[0]?.value ?? 0}
		caption="of {live[0]?.total.toLocaleString()}"
		icon={FileTextIcon}
	/>
	<StatCard.Root
		label="Live items"
		value={live[1]?.value ?? 0}
		caption="of {live[1]?.total.toLocaleString()}"
		icon={DatabaseIcon}
	/>
	<StatCard.Root
		label="Drafts"
		value={add(published, 'draft').toLocaleString()}
		caption="not live yet"
		icon={FilePenIcon}
	/>
	<StatCard.Root
		label="Unpublished changes"
		value={add(published, 'changed').toLocaleString()}
		caption="to what is live"
		icon={HistoryIcon}
	/>
</div>
