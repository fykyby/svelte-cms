<script lang="ts">
	import { error } from '@sveltejs/kit';
	import type { CmsConfig } from '../core/config.js';
	import AdminShell from './AdminShell.svelte';
	import LoginPage from './auth/LoginPage.svelte';
	import SignUpPage from './auth/SignUpPage.svelte';
	import EditorPage from './editor/EditorPage.svelte';
	import PagesPage from './pages/PagesPage.svelte';

	interface Props {
		config: CmsConfig;
		/** The path inside the admin panel, from its route's params. */
		path: string;
	}

	let { config, path }: Props = $props();

	const pageId = $derived(/^pages\/([^/]+)$/.exec(path)?.[1]);
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if path === 'login'}
	<LoginPage />
{:else if path === 'sign-up'}
	<SignUpPage />
{:else if path === ''}
	<AdminShell><PagesPage {config} /></AdminShell>
{:else if pageId}
	<AdminShell><EditorPage {config} id={pageId} /></AdminShell>
{:else}
	{error(404, 'Page not found')}
{/if}
