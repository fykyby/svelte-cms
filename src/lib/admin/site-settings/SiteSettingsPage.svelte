<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import { getLaunchChecks, getSiteSettings } from '../../remote/admin-site-settings.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import Toolbar from '../Toolbar.svelte';
	import FaviconDialog from './FaviconDialog.svelte';
	import HomeLabelDialog from './HomeLabelDialog.svelte';
	import LaunchDialog from './LaunchDialog.svelte';
	import LocationsDialog from './LocationsDialog.svelte';
	import MaintenanceDialog from './MaintenanceDialog.svelte';
	import NotFoundPageDialog from './NotFoundPageDialog.svelte';

	/** What visitors get. The settings for search engines and shared links have a page of their own. */
	const { notFoundPage, favicon, maintenance, homeLabel, locations } = $derived(
		await getSiteSettings()
	);
	const icon = $derived(favicon && (await getMedia(favicon)));
	const checks = $derived(await getLaunchChecks());
	const todo = $derived(checks.filter(({ done }) => !done).length);

	let dialog = $state.raw<
		'launch' | 'locations' | 'favicon' | 'not-found' | 'breadcrumbs' | 'maintenance' | undefined
	>();
	const close = () => (dialog = undefined);

	const notFoundText = $derived.by(() => {
		if (!notFoundPage) return 'None: visitors get a plain error for addresses that lead nowhere';
		const { path, status } = notFoundPage;
		return status === 'draft' ? `${path} (not used until it is published)` : path;
	});
</script>

{#snippet actions()}
	<Button.Root variant="outline" size="sm" onclick={() => (dialog = 'launch')}>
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
			value={notFoundText}
			onchange={() => (dialog = 'not-found')}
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
	</ItemList.Root>
</AdminPage>

{#if dialog === 'launch'}
	<LaunchDialog {checks} onclose={close} />
{:else if dialog === 'locations'}
	<LocationsDialog current={locations} onclose={close} />
{:else if dialog === 'favicon'}
	<FaviconDialog current={favicon} onclose={close} />
{:else if dialog === 'not-found'}
	<NotFoundPageDialog current={notFoundPage?.id} onclose={close} />
{:else if dialog === 'breadcrumbs'}
	<HomeLabelDialog current={homeLabel} onclose={close} />
{:else if dialog === 'maintenance'}
	<MaintenanceDialog current={maintenance} onclose={close} />
{/if}
