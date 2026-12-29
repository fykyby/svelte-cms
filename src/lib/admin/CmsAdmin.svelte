<script lang="ts">
	import { error } from '@sveltejs/kit';
	import LoginPage from './auth/LoginPage.svelte';
	import SignUpPage from './auth/SignUpPage.svelte';
	import AdminHome from './AdminHome.svelte';

	interface Props {
		/** The path inside the admin panel, from its route's params. */
		path: string;
	}

	let { path }: Props = $props();

	const pages: Record<string, typeof LoginPage> = {
		'': AdminHome,
		login: LoginPage,
		'sign-up': SignUpPage
	};
	const Page = $derived(Object.hasOwn(pages, path) ? pages[path] : error(404, 'Page not found'));
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<Page />
