<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { formatBytes } from '../../core/media.js';
	import { describeCacheTime } from '../../core/page-cache.js';
	import type { ChosenPage } from '../../core/site-settings.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import {
		getLaunchChecks,
		getPageCacheInfo,
		getSiteSettings
	} from '../../remote/admin-site-settings.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import Toolbar from '../Toolbar.svelte';
	import FaviconDialog from './FaviconDialog.svelte';
	import HomeLabelDialog from './HomeLabelDialog.svelte';
	import LaunchDialog from './LaunchDialog.svelte';
	import LocationsDialog from './LocationsDialog.svelte';
	import MaintenanceDialog from './MaintenanceDialog.svelte';
	import PageCacheDialog from './PageCacheDialog.svelte';
	import PageChoiceDialog from './PageChoiceDialog.svelte';

	/** What visitors get. The settings for search engines and shared links have a page of their own. */
	const { notFoundPage, errorPage, favicon, maintenance, homeLabel, locations, pageCache } =
		$derived(await getSiteSettings());
	const icon = $derived(favicon && (await getMedia(favicon)));
	const cached = $derived(await getPageCacheInfo());
	const checks = $derived(await getLaunchChecks());
	const todo = $derived(checks.filter(({ done }) => !done).length);

	let dialog = $state.raw<
		| 'launch'
		| 'locations'
		| 'favicon'
		| 'not-found'
		| 'error'
		| 'breadcrumbs'
		| 'maintenance'
		| 'page-cache'
		| undefined
	>();
	const close = () => (dialog = undefined);

	function describe(page: ChosenPage | null, none: string) {
		if (!page) return none;
		return page.status === 'draft'
			? m.not_used_until_it_is_published({ path: page.path })
			: page.path;
	}
</script>

{#snippet actions()}
	<Button.Root variant="outline" onclick={() => (dialog = 'launch')}>
		{todo ? m.launch_checklist_to_do({ count: todo }) : m.launch_checklist_button()}
	</Button.Root>
{/snippet}

<AdminPage title={m.site_settings()}>
	<Toolbar {actions} />
	<ItemList.Root card>
		<SettingRow
			title={m.locations_name()}
			name={m.locations_to_edit()}
			value={locations.map(({ name, city }) => name || city).join(', ') ||
				m.none_only_needed_if_customers_come_to()}
			onchange={() => (dialog = 'locations')}
		/>
		<SettingRow
			title={m.favicon_name()}
			name={m.favicon_to_edit()}
			value={icon ? icon.name : m.none_browsers_show_the_icon_of_the()}
			onchange={() => (dialog = 'favicon')}
		/>
		<SettingRow
			title={m.not_found_page()}
			name={m.not_found_page_label()}
			value={describe(notFoundPage, m.none_visitors_get_a_page_nowhere())}
			onchange={() => (dialog = 'not-found')}
		/>
		<SettingRow
			title={m.error_page()}
			name={m.error_page_name()}
			value={describe(errorPage, m.none_visitors_get_a_page_wrong())}
			onchange={() => (dialog = 'error')}
		/>
		<SettingRow
			title={m.breadcrumbs()}
			name={m.breadcrumbs_to_edit()}
			value={m.they_start_with({ homeLabel })}
			onchange={() => (dialog = 'breadcrumbs')}
		/>
		<SettingRow
			title={m.maintenance_mode_title()}
			name={m.maintenance_mode_label()}
			value={maintenance.enabled
				? m.on_visitors_get_instead_of_the_site({ title: maintenance.title })
				: m.off_visitors_see_the_site()}
			onchange={() => (dialog = 'maintenance')}
		/>
		{#if cached}
			<SettingRow
				title={m.page_cache_title()}
				name={m.page_cache_name()}
				value={pageCache.enabled
					? m.cache_is_on({
							entries: m.cache_entries({
								count: cached.entries,
								size: formatBytes(cached.bytes),
								max: formatBytes(cached.maxBytes)
							}),
							age: describeCacheTime(pageCache.seconds)
						})
					: m.off_state()}
				onchange={() => (dialog = 'page-cache')}
			/>
		{/if}
	</ItemList.Root>
</AdminPage>

{#if dialog === 'launch'}
	<LaunchDialog {checks} onclose={close} />
{:else if dialog === 'locations'}
	<LocationsDialog current={locations} onclose={close} />
{:else if dialog === 'favicon'}
	<FaviconDialog current={favicon} onclose={close} />
{:else if dialog === 'not-found'}
	<PageChoiceDialog kind="not-found" current={notFoundPage?.id} onclose={close} />
{:else if dialog === 'error'}
	<PageChoiceDialog kind="error" current={errorPage?.id} onclose={close} />
{:else if dialog === 'breadcrumbs'}
	<HomeLabelDialog current={homeLabel} onclose={close} />
{:else if dialog === 'maintenance'}
	<MaintenanceDialog current={maintenance} onclose={close} />
{:else if dialog === 'page-cache' && cached}
	<PageCacheDialog current={pageCache} info={cached} onclose={close} />
{/if}
