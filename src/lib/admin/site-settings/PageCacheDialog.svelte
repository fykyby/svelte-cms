<script lang="ts">
	import { Button, Dialog, Field, Select, Switch, toast } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { formatBytes } from '../../core/media.js';
	import {
		CACHE_TIMES,
		describeCacheTime,
		savePageCacheSchema,
		type PageCacheInfo,
		type PageCacheSettings
	} from '../../core/page-cache.js';
	import { clearPageCache, savePageCache } from '../../remote/admin-site-settings.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	interface Props {
		current: PageCacheSettings;
		info: PageCacheInfo;
		onclose: () => void;
	}

	let { current, info, onclose }: Props = $props();

	let open = $state(true);
	let enabled = $state(untrack(() => current.enabled));
	let seconds = $state(untrack(() => String(current.seconds)));

	const uid = $props.id();
	const save = savePageCache.for(uid);
	const clear = clearPageCache.for(uid);

	const form = save.preflight(savePageCacheSchema).enhance(async (form) => {
		if (!(await form.submit()) || !save.result) return;
		toast.success('Page cache saved');
		open = false;
	});
	const clearForm = clear.enhance(async (form) => {
		if ((await form.submit()) && clear.result) toast.success('Page cache cleared');
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Page Cache</Dialog.Title>
			<Dialog.Description>
				Keeps pages in memory, so that they load faster. Published changes show at once.
			</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={[...(save.fields.issues() ?? []), ...(clear.fields.issues() ?? [])]} />
			<Field.Root>
				<div class="flex items-center gap-3">
					<Switch.Root name={save.fields.enabled.as('checkbox').name} bind:checked={enabled} />
					<Field.Label>Enable cache</Field.Label>
				</div>
			</Field.Root>
			<Field.Root>
				<Field.Label>Maximum age</Field.Label>
				<Select.Root type="single" name={save.fields.seconds.as('text').name} bind:value={seconds}>
					<Select.Trigger class="w-full">{describeCacheTime(Number(seconds))}</Select.Trigger>
					<Select.Content>
						{#each CACHE_TIMES as { seconds, label } (seconds)}
							<Select.Item value={String(seconds)} {label}>{label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				<Field.Error errors={save.fields.seconds.issues()?.map(({ message }) => message)} />
			</Field.Root>
			<p class="text-footnote text-muted-foreground">
				{info.entries}
				{info.entries === 1 ? 'entry' : 'entries'}, {formatBytes(info.bytes)} of {formatBytes(
					info.maxBytes
				)}
			</p>
			<Dialog.Footer>
				<Button.Root
					type="submit"
					form="{uid}-clear"
					variant="outline"
					disabled={!current.enabled}
					loading={!!clear.pending}
				>
					Clear cache
				</Button.Root>
				<Button.Root type="submit" loading={!!save.pending}>Save</Button.Root>
			</Dialog.Footer>
		</form>
		<!-- Hidden, as the dialog would leave a gap for it. -->
		<form {...clearForm} id="{uid}-clear" class="hidden"></form>
	</Dialog.Content>
</Dialog.Root>
