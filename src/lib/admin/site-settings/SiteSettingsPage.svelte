<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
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

	function describe(page: ChosenPage | null, when: string) {
		if (!page) return `None: visitors get a simple built-in page ${when}`;
		return page.status === 'draft' ? `${page.path} (not used until it is published)` : page.path;
	}
</script>

{#snippet actions()}
	<Button.Root variant="outline" onclick={() => (dialog = 'launch')}>
		Launch checklist{todo ? ` (${todo} to do)` : ''}
	</Button.Root>
{/snippet}

<AdminPage title="Site Settings">
	<Toolbar {actions} />
	<ItemList.Root card>
		<SettingRow
			title="Locations"
			name="locations"
			value={locations.map(({ name, city }) => name || city).join(', ') ||
				'None: only needed if customers come to you'}
			onchange={() => (dialog = 'locations')}
		/>
		<SettingRow
			title="Favicon"
			name="favicon"
			value={icon ? icon.name : 'None: browsers show the icon of the app, if it has one'}
			onchange={() => (dialog = 'favicon')}
		/>
		<SettingRow
			title="Not Found Page"
			name="not found page"
			value={describe(notFoundPage, 'for addresses that lead nowhere')}
			onchange={() => (dialog = 'not-found')}
		/>
		<SettingRow
			title="Error Page"
			name="error page"
			value={describe(errorPage, 'when something goes wrong')}
			onchange={() => (dialog = 'error')}
		/>
		<SettingRow
			title="Breadcrumbs"
			name="breadcrumbs"
			value="They start with “{homeLabel}”"
			onchange={() => (dialog = 'breadcrumbs')}
		/>
		<SettingRow
			title="Maintenance Mode"
			name="maintenance mode"
			value={maintenance.enabled
				? `On: visitors get “${maintenance.title}” instead of the site`
				: 'Off: visitors see the site'}
			onchange={() => (dialog = 'maintenance')}
		/>
		{#if cached}
			<SettingRow
				title="Page Cache"
				name="page cache"
				value={pageCache.enabled
					? `On: ${cached.entries} ${cached.entries === 1 ? 'entry' : 'entries'}, ${formatBytes(cached.bytes)} of ${formatBytes(cached.maxBytes)}, maximum age ${describeCacheTime(pageCache.seconds)}`
					: 'Off'}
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
