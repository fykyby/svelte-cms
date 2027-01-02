<script lang="ts">
	import { error } from '@sveltejs/kit';
	import { m } from '../paraglide/messages.js';
	import SiteIcons from '../site/SiteIcons.svelte';
	import { findCollection, type CmsConfig } from '../core/config.js';
	import AccountPage from './account/AccountPage.svelte';
	import AdminShell from './AdminShell.svelte';
	import LanguageProvider from './LanguageProvider.svelte';
	import { provideConfig } from './config-context.js';
	import ConfirmEmailPage from './auth/ConfirmEmailPage.svelte';
	import ForgotPasswordPage from './auth/ForgotPasswordPage.svelte';
	import InvitationPage from './auth/InvitationPage.svelte';
	import LoginCodePage from './auth/LoginCodePage.svelte';
	import LoginPage from './auth/LoginPage.svelte';
	import ResetPasswordPage from './auth/ResetPasswordPage.svelte';
	import SignUpPage from './auth/SignUpPage.svelte';
	import CollectionsPage from './collections/CollectionsPage.svelte';
	import ItemEditorPage from './collections/ItemEditorPage.svelte';
	import ItemsPage from './collections/ItemsPage.svelte';
	import DashboardPage from './dashboard/DashboardPage.svelte';
	import EditorPage from './editor/EditorPage.svelte';
	import LayoutEditorPage from './layouts/LayoutEditorPage.svelte';
	import LayoutsPage from './layouts/LayoutsPage.svelte';
	import MediaPage from './media/MediaPage.svelte';
	import PagesPage from './pages/PagesPage.svelte';
	import RedirectsPage from './redirects/RedirectsPage.svelte';
	import SearchPerformancePage from './search-performance/SearchPerformancePage.svelte';
	import SeoPage from './seo/SeoPage.svelte';
	import SeoSettingsPage from './seo/SeoSettingsPage.svelte';
	import SharedBlockEditorPage from './shared-blocks/SharedBlockEditorPage.svelte';
	import SharedBlocksPage from './shared-blocks/SharedBlocksPage.svelte';
	import SiteSettingsPage from './site-settings/SiteSettingsPage.svelte';
	import RoleEditorPage from './users/RoleEditorPage.svelte';
	import UsersPage from './users/UsersPage.svelte';

	interface Props {
		config: CmsConfig;
		/** The path inside the admin panel, from its route's params. */
		path: string;
	}

	let { config, path }: Props = $props();
	provideConfig(() => config);

	const pageId = $derived(/^pages\/([^/]+)$/.exec(path)?.[1]);
	const sharedBlockId = $derived(/^shared-blocks\/([^/]+)$/.exec(path)?.[1]);
	const [, collectionName, itemId] = $derived(
		/^collections\/([^/]+)(?:\/([^/]+))?$/.exec(path) ?? []
	);
	const collection = $derived(collectionName && findCollection(config, collectionName));
	const roleId = $derived(/^users\/roles\/([^/]+)$/.exec(path)?.[1]);
	const layoutName = $derived(/^layouts\/(.+)$/.exec(path)?.[1]);
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<SiteIcons />

<LanguageProvider>
	{#if path === 'login'}
		<LoginPage />
	{:else if path === 'login/code'}
		<LoginCodePage />
	{:else if path === 'sign-up'}
		<SignUpPage />
	{:else if path === 'forgot-password'}
		<ForgotPasswordPage />
	{:else if path === 'reset-password'}
		<ResetPasswordPage />
	{:else if path === 'confirm-email'}
		<ConfirmEmailPage />
	{:else if path === 'invitation'}
		<InvitationPage />
	{:else if path === ''}
		<AdminShell {config}><DashboardPage /></AdminShell>
	{:else if path === 'pages'}
		<AdminShell {config}><PagesPage {config} /></AdminShell>
	{:else if pageId}
		<AdminShell {config}><EditorPage {config} id={pageId} /></AdminShell>
	{:else if path === 'shared-blocks'}
		<AdminShell {config}><SharedBlocksPage {config} /></AdminShell>
	{:else if sharedBlockId}
		<AdminShell {config}><SharedBlockEditorPage {config} id={sharedBlockId} /></AdminShell>
	{:else if path === 'collections'}
		<AdminShell {config}><CollectionsPage /></AdminShell>
	{:else if collection && itemId}
		<AdminShell {config}>
			<!-- Links lead from one item to another, and the old one isn't in the new collection. -->
			{#key itemId}<ItemEditorPage {config} {collection} id={itemId} />{/key}
		</AdminShell>
	{:else if collection}
		<AdminShell {config}>
			{#key collection}<ItemsPage {collection} />{/key}
		</AdminShell>
	{:else if path === 'layouts'}
		<AdminShell {config}><LayoutsPage /></AdminShell>
	{:else if layoutName}
		<AdminShell {config}><LayoutEditorPage {config} name={layoutName} /></AdminShell>
	{:else if path === 'media' || path === 'media/uploads'}
		<AdminShell {config}><MediaPage /></AdminShell>
	{:else if path === 'redirects'}
		<AdminShell {config}><RedirectsPage /></AdminShell>
	{:else if path === 'seo'}
		<AdminShell {config}><SeoPage /></AdminShell>
	{:else if path === 'seo/performance'}
		<AdminShell {config}><SearchPerformancePage /></AdminShell>
	{:else if path === 'seo/settings'}
		<AdminShell {config}><SeoSettingsPage /></AdminShell>
	{:else if path === 'users' || path === 'users/visitors' || path === 'users/roles'}
		<AdminShell {config}><UsersPage /></AdminShell>
	{:else if roleId}
		<AdminShell {config}><RoleEditorPage id={roleId} /></AdminShell>
	{:else if path === 'settings'}
		<AdminShell {config}><SiteSettingsPage /></AdminShell>
	{:else if path === 'account'}
		<AdminShell {config}><AccountPage /></AdminShell>
	{:else}
		{error(404, m.page_not_found())}
	{/if}
</LanguageProvider>
