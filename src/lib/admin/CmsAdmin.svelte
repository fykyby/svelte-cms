<script lang="ts">
	import { error } from '@sveltejs/kit';
	import type { CmsConfig } from '../core/config.js';
	import AdminShell from './AdminShell.svelte';
	import ConfirmEmailPage from './auth/ConfirmEmailPage.svelte';
	import ForgotPasswordPage from './auth/ForgotPasswordPage.svelte';
	import LoginPage from './auth/LoginPage.svelte';
	import ResetPasswordPage from './auth/ResetPasswordPage.svelte';
	import SignUpPage from './auth/SignUpPage.svelte';
	import EditorPage from './editor/EditorPage.svelte';
	import LayoutEditorPage from './layouts/LayoutEditorPage.svelte';
	import LayoutsPage from './layouts/LayoutsPage.svelte';
	import MediaPage from './media/MediaPage.svelte';
	import PagesPage from './pages/PagesPage.svelte';
	import RedirectsPage from './redirects/RedirectsPage.svelte';
	import SharedBlockEditorPage from './shared-blocks/SharedBlockEditorPage.svelte';
	import SharedBlocksPage from './shared-blocks/SharedBlocksPage.svelte';
	import SettingsPage from './settings/SettingsPage.svelte';

	interface Props {
		config: CmsConfig;
		/** The path inside the admin panel, from its route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const pageId = $derived(/^pages\/([^/]+)$/.exec(path)?.[1]);
	const sharedBlockId = $derived(/^shared-blocks\/([^/]+)$/.exec(path)?.[1]);
	const layoutName = $derived(/^layouts\/(.+)$/.exec(path)?.[1]);
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if path === 'login'}
	<LoginPage />
{:else if path === 'sign-up'}
	<SignUpPage />
{:else if path === 'forgot-password'}
	<ForgotPasswordPage />
{:else if path === 'reset-password'}
	<ResetPasswordPage />
{:else if path === 'confirm-email'}
	<ConfirmEmailPage />
{:else if path === ''}
	<AdminShell><PagesPage {config} /></AdminShell>
{:else if pageId}
	<AdminShell><EditorPage {config} id={pageId} /></AdminShell>
{:else if path === 'shared-blocks'}
	<AdminShell><SharedBlocksPage {config} /></AdminShell>
{:else if sharedBlockId}
	<AdminShell><SharedBlockEditorPage {config} id={sharedBlockId} /></AdminShell>
{:else if path === 'layouts'}
	<AdminShell><LayoutsPage /></AdminShell>
{:else if layoutName}
	<AdminShell><LayoutEditorPage {config} name={layoutName} /></AdminShell>
{:else if path === 'media'}
	<AdminShell><MediaPage /></AdminShell>
{:else if path === 'redirects'}
	<AdminShell><RedirectsPage /></AdminShell>
{:else if path === 'settings'}
	<AdminShell><SettingsPage /></AdminShell>
{:else}
	{error(404, 'Page not found')}
{/if}
