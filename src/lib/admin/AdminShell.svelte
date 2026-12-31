<script lang="ts">
	import { Sidebar } from '@fykyby/svelte-ui';
	import BlocksIcon from '@lucide/svelte/icons/blocks';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import FileUpIcon from '@lucide/svelte/icons/file-up';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import ImagesIcon from '@lucide/svelte/icons/images';
	import PanelsTopLeftIcon from '@lucide/svelte/icons/panels-top-left';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import SearchCheckIcon from '@lucide/svelte/icons/search-check';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import SignpostIcon from '@lucide/svelte/icons/signpost';
	import UsersIcon from '@lucide/svelte/icons/users';
	import VisitorsIcon from '@lucide/svelte/icons/contact';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import type { CmsConfig } from '../core/config.js';
	import { MEDIA_PATH } from '../core/media.js';
	import {
		ADMIN_PATH,
		COLLECTIONS_PATH,
		LAYOUTS_PATH,
		REDIRECTS_PATH,
		SEARCH_PERFORMANCE_PATH,
		SEO_PATH,
		SEO_SETTINGS_PATH,
		SHARED_BLOCKS_PATH,
		SITE_SETTINGS_PATH,
		UPLOADS_PATH,
		USERS_PATH,
		VISITORS_PATH
	} from '../core/paths.js';
	import { hasSearchConsole } from '../remote/admin-search-performance.remote.js';
	import { hasUploads } from '../remote/admin-uploads.remote.js';
	import { hasVisitors } from '../remote/admin-users.remote.js';
	import { getCurrentUser } from '../remote/auth.remote.js';
	import AccountMenu from './AccountMenu.svelte';

	let { config, children }: { config: CmsConfig; children: Snippet } = $props();

	const user = $derived(await getCurrentUser());
	const isAdmin = $derived(user.role === 'admin');
	const canHaveAccounts = $derived(await hasVisitors());

	const path = $derived(page.url.pathname);
	const contentLinks = $derived([
		{
			label: 'Pages',
			href: ADMIN_PATH,
			icon: FileTextIcon,
			isActive: path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/pages/`)
		},
		...(config.collections?.length
			? [
					{
						label: 'Collections',
						href: COLLECTIONS_PATH,
						icon: DatabaseIcon,
						isActive: path.startsWith(COLLECTIONS_PATH)
					}
				]
			: []),
		{
			label: 'Shared Blocks',
			href: SHARED_BLOCKS_PATH,
			icon: BlocksIcon,
			isActive: path.startsWith(SHARED_BLOCKS_PATH)
		},
		{
			label: 'Layouts',
			href: LAYOUTS_PATH,
			icon: PanelsTopLeftIcon,
			isActive: path.startsWith(LAYOUTS_PATH)
		},
		{
			label: 'Media',
			href: MEDIA_PATH,
			icon: ImagesIcon,
			isActive: path === MEDIA_PATH
		},
		...((await hasUploads())
			? [
					{
						label: 'Uploads',
						href: UPLOADS_PATH,
						icon: FileUpIcon,
						isActive: path === UPLOADS_PATH
					}
				]
			: []),
		{
			label: 'Redirects',
			href: REDIRECTS_PATH,
			icon: SignpostIcon,
			isActive: path === REDIRECTS_PATH
		}
	]);
	// Links that are left out are only hidden: the server refuses what editors can't do.
	const seoLinks = $derived([
		{
			label: 'SEO Check',
			href: SEO_PATH,
			icon: SearchCheckIcon,
			isActive: path === SEO_PATH
		},
		// Without a connection, it is only where admins make one.
		...(isAdmin || (await hasSearchConsole())
			? [
					{
						label: 'Search Performance',
						href: SEARCH_PERFORMANCE_PATH,
						icon: ChartLineIcon,
						isActive: path === SEARCH_PERFORMANCE_PATH
					}
				]
			: []),
		...(isAdmin
			? [
					{
						label: 'SEO Settings',
						href: SEO_SETTINGS_PATH,
						icon: SlidersHorizontalIcon,
						isActive: path === SEO_SETTINGS_PATH
					}
				]
			: [])
	]);
	const siteLinks = $derived([
		{
			label: 'Users',
			href: USERS_PATH,
			icon: UsersIcon,
			isActive: path === USERS_PATH
		},
		...(isAdmin && canHaveAccounts
			? [
					{
						label: 'Visitors',
						href: VISITORS_PATH,
						icon: VisitorsIcon,
						isActive: path === VISITORS_PATH
					}
				]
			: []),
		{
			label: 'Site Settings',
			href: SITE_SETTINGS_PATH,
			icon: SettingsIcon,
			isActive: path === SITE_SETTINGS_PATH
		}
	]);
</script>

{#snippet group(label: string, items: typeof contentLinks)}
	<Sidebar.Group>
		<Sidebar.GroupLabel>{label}</Sidebar.GroupLabel>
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
		<!-- On small screens, the kit puts a header with the button to close it above this. -->
		<Sidebar.Content
			class="border-sidebar-border in-data-[mobile=true]:mt-2 in-data-[mobile=true]:border-t"
		>
			{@render group('Content', contentLinks)}
			{@render group('SEO', seoLinks)}
			{#if isAdmin}{@render group('Site', siteLinks)}{/if}
		</Sidebar.Content>

		<Sidebar.Footer>
			<AccountMenu name={user.name} />
		</Sidebar.Footer>
	</Sidebar.Root>

	<Sidebar.Inset>
		{@render children()}
	</Sidebar.Inset>
</Sidebar.Provider>
