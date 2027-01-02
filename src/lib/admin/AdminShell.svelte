<script lang="ts">
	import { Sidebar } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import ImagesIcon from '@lucide/svelte/icons/images';
	import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
	import PanelsTopLeftIcon from '@lucide/svelte/icons/panels-top-left';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import SignpostIcon from '@lucide/svelte/icons/signpost';
	import UsersIcon from '@lucide/svelte/icons/users';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { m } from '../paraglide/messages.js';
	import type { CmsConfig } from '../core/config.js';
	import {
		ADMIN_PATH,
		COLLECTIONS_PATH,
		LAYOUTS_PATH,
		MEDIA_PATH,
		PAGES_PATH,
		REDIRECTS_PATH,
		SEARCH_PERFORMANCE_PATH,
		SEO_PATH,
		SEO_SETTINGS_PATH,
		SHARED_BLOCKS_PATH,
		SITE_SETTINGS_PATH,
		USERS_PATH
	} from '../core/paths.js';
	import { hasSearchConsole } from '../remote/admin-search-performance.remote.js';
	import { getCurrentUser } from '../remote/auth.remote.js';
	import { provideAccess } from './access.js';
	import AccountMenu from './AccountMenu.svelte';

	let { config, children }: { config: CmsConfig; children: Snippet } = $props();

	// Before the user is loaded, as a context can't be set after that. The page waits for it below.
	const access = provideAccess(() => user);
	const user = $derived(await getCurrentUser());

	const path = $derived(page.url.pathname);
	const dashboardLinks = $derived([
		{
			label: m.dashboard(),
			href: ADMIN_PATH,
			icon: LayoutDashboardIcon,
			isActive: path === ADMIN_PATH
		}
	]);
	const contentLinks = $derived([
		{
			label: m.pages(),
			href: PAGES_PATH,
			icon: FileTextIcon,
			isActive: path.startsWith(PAGES_PATH)
		},
		...(user && config.collections?.some((collection) => access.canUseItems(collection, 'view'))
			? [
					{
						label: m.collections(),
						href: COLLECTIONS_PATH,
						icon: DatabaseIcon,
						isActive: path.startsWith(COLLECTIONS_PATH)
					}
				]
			: []),
		{
			label: m.shared_blocks(),
			href: SHARED_BLOCKS_PATH,
			icon: BlocksIcon,
			isActive: path.startsWith(SHARED_BLOCKS_PATH)
		},
		{
			label: m.layouts(),
			href: LAYOUTS_PATH,
			icon: PanelsTopLeftIcon,
			isActive: path.startsWith(LAYOUTS_PATH)
		},
		{
			label: m.media(),
			href: MEDIA_PATH,
			icon: ImagesIcon,
			isActive: path.startsWith(MEDIA_PATH)
		},
		...(user && access.can('redirects.edit')
			? [
					{
						label: m.redirects(),
						href: REDIRECTS_PATH,
						icon: SignpostIcon,
						isActive: path === REDIRECTS_PATH
					}
				]
			: [])
	]);
	// Links that are left out are only hidden: the server refuses what a role doesn't allow.
	const seoLinks = $derived([
		...(user && access.can('seo-check.view')
			? [
					{
						label: m.seo_check(),
						href: SEO_PATH,
						icon: SearchCheckIcon,
						isActive: path === SEO_PATH
					}
				]
			: []),
		// Without a connection, it is only where someone makes one.
		...((user && access.can('seo-settings.edit')) || (await hasSearchConsole())
			? [
					{
						label: m.search_performance(),
						href: SEARCH_PERFORMANCE_PATH,
						icon: ChartLineIcon,
						isActive: path === SEARCH_PERFORMANCE_PATH
					}
				]
			: []),
		...(user && access.can('seo-settings.edit')
			? [
					{
						label: m.seo_settings(),
						href: SEO_SETTINGS_PATH,
						icon: SlidersHorizontalIcon,
						isActive: path === SEO_SETTINGS_PATH
					}
				]
			: [])
	]);
	const siteLinks = $derived([
		...(user && access.can('users.view')
			? [
					{
						label: m.users(),
						href: USERS_PATH,
						icon: UsersIcon,
						isActive: path.startsWith(USERS_PATH)
					}
				]
			: []),
		...(user && access.can('site-settings.edit')
			? [
					{
						label: m.site_settings(),
						href: SITE_SETTINGS_PATH,
						icon: SettingsIcon,
						isActive: path === SITE_SETTINGS_PATH
					}
				]
			: [])
	]);
</script>

{#snippet group(label: string | undefined, items: typeof contentLinks)}
	<Sidebar.Group>
		{#if label}<Sidebar.GroupLabel>{label}</Sidebar.GroupLabel>{/if}
		<Sidebar.Menu>
			{#each items as { label, href, icon: Icon, isActive } (href)}
				<Sidebar.MenuItem>
					<Sidebar.MenuButton {href} {isActive}>
						<Icon />
						<span>{label}</span>
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
			{/each}
		</Sidebar.Menu>
	</Sidebar.Group>
{/snippet}

<!-- Always open on desktop. On small screens it slides in over the page. -->
<Sidebar.Provider shortcut={false}>
	<Sidebar.Root collapsible="none">
		<!-- As high as the header of `AdminPage`, so that their lines meet. On small screens, the kit puts
		     a row with the button to close the sidebar above this, and the title goes next to the button. -->
		<Sidebar.Header
			class="h-16 shrink-0 justify-center border-b border-glass-edge px-5 py-0 in-data-[mobile=true]:absolute in-data-[mobile=true]:top-2 in-data-[mobile=true]:left-14 in-data-[mobile=true]:h-10 in-data-[mobile=true]:border-b-0 in-data-[mobile=true]:px-0"
		>
			<span class="text-headline">CMS</span>
		</Sidebar.Header>

		<Sidebar.Content
			class="border-sidebar-border in-data-[mobile=true]:mt-2 in-data-[mobile=true]:border-t"
		>
			{@render group(undefined, dashboardLinks)}
			{@render group(m.content(), contentLinks)}
			{#if seoLinks.length}{@render group('SEO', seoLinks)}{/if}
			{#if siteLinks.length}{@render group(m.site(), siteLinks)}{/if}
		</Sidebar.Content>

		<Sidebar.Footer>
			<AccountMenu name={user.name} />
		</Sidebar.Footer>
	</Sidebar.Root>

	<Sidebar.Inset>
		{#if user}{@render children()}{/if}
	</Sidebar.Inset>
</Sidebar.Provider>
