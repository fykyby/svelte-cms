<script lang="ts">
	import { ToggleGroup } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { USERS_PATH, VISITORS_PATH } from '../../core/paths.js';
	import { hasVisitors } from '../../remote/admin-users.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import UserList from './UserList.svelte';
	import VisitorList from './VisitorList.svelte';

	const showsVisitors = $derived(page.url.pathname === VISITORS_PATH);
	/** For the switch, which shouldn't wait until the other section has loaded. */
	const chosen = $derived($state.eager(page.url.pathname) === VISITORS_PATH ? 'visitors' : 'users');
	const hasSections = $derived(showsVisitors || (await hasVisitors()));

	function show(section: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(section === 'visitors' ? VISITORS_PATH : USERS_PATH);
	}
</script>

{#snippet sections()}
	<ToggleGroup.Root type="single" required aria-label="Section" bind:value={() => chosen, show}>
		<ToggleGroup.Item value="users">Users</ToggleGroup.Item>
		<ToggleGroup.Item value="visitors">Visitors</ToggleGroup.Item>
	</ToggleGroup.Root>
{/snippet}

<AdminPage title="Users" status={hasSections ? sections : undefined} fill>
	{#if showsVisitors}<VisitorList />{:else}<UserList />{/if}
</AdminPage>
