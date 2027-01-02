<script lang="ts">
	import { Alert, Button, toast } from '@fykyby/svelte-ui';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import { m } from '../../paraglide/messages.js';
	import type { DraftActivity } from '../../core/presence.js';

	interface Props {
		activity: DraftActivity | undefined;
		/** The one that the editor shows. */
		revision: number;
		/** The editor's own save must not look like someone else's. */
		saving: boolean;
		unsaved: boolean;
		/** Brings what was saved into the editor. */
		onload: () => Promise<void>;
	}

	/** Says that someone saved the draft after this editor loaded it. */
	let { activity, revision, saving, unsaved, onload }: Props = $props();

	const newer = $derived(
		!saving && activity && activity.revision > revision ? activity : undefined
	);
	let loading = $state(false);

	const describe = ({ savedBy }: DraftActivity) =>
		savedBy?.self
			? m.you_saved_changes_in_another_tab()
			: savedBy
				? m.person_saved_changes({ name: savedBy.name })
				: m.someone_saved_changes();

	async function load() {
		loading = true;
		try {
			await onload();
		} catch {
			toast.error(m.the_changes_could_not_be_loaded());
		} finally {
			loading = false;
		}
	}
</script>

<!-- Always there, so that screen readers notice when it gets something to say. -->
<div role="status" class={newer ? 'shrink-0' : 'sr-only'}>
	{#if newer}
		<Alert.Root variant="info" role={null} class="flex flex-wrap items-center gap-3">
			<div class="grid min-w-0 flex-1 basis-60 gap-1">
				<Alert.Title>{describe(newer)}</Alert.Title>
				<Alert.Description>
					{unsaved
						? m.you_can_combine_them_with_yours()
						: m.you_still_see_the_version_before_that()}
				</Alert.Description>
			</div>
			<Button.Root size="sm" variant="outline" {loading} onclick={load}>
				<RefreshCwIcon data-icon="inline-start" />
				{unsaved ? m.combine() : m.show_changes()}
			</Button.Root>
		</Alert.Root>
	{/if}
</div>
