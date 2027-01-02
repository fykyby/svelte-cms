<script lang="ts">
	import { StatCard } from '@fykyby/svelte-ui';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import FilePenIcon from '@lucide/svelte/icons/file-pen';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import { showNumber } from '../../core/admin-numbers.js';
	import { m } from '../../paraglide/messages.js';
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
			return { value: showNumber(total - add(list, 'draft')), total };
		})
	);
</script>

<div class="grid grid-cols-2 gap-6 @3xl:grid-cols-4">
	<StatCard.Root
		label={m.live_pages()}
		value={live[0]?.value ?? 0}
		caption={m.of_total({ count: showNumber(live[0]?.total) })}
		icon={FileTextIcon}
	/>
	<StatCard.Root
		label={m.live_items()}
		value={live[1]?.value ?? 0}
		caption={m.of_total({ count: showNumber(live[1]?.total) })}
		icon={DatabaseIcon}
	/>
	<StatCard.Root
		label={m.drafts()}
		value={showNumber(add(published, 'draft'))}
		caption={m.not_live_yet()}
		icon={FilePenIcon}
	/>
	<StatCard.Root
		label={m.changes_to_publish()}
		value={showNumber(add(published, 'changed'))}
		caption={m.to_what_is_live()}
		icon={HistoryIcon}
	/>
</div>
