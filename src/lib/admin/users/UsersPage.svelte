<script lang="ts">
	import { ToggleGroup } from '@fykyby/svelte-ui';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { ROLES_PATH, USERS_PATH, VISITORS_PATH } from '../../core/paths.js';
	import { hasVisitors } from '../../remote/admin-users.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import { getAccess } from '../access.js';
	import RoleList from './RoleList.svelte';
	import UserList from './UserList.svelte';
	import VisitorList from './VisitorList.svelte';

	const access = getAccess();
	const SECTIONS = { users: USERS_PATH, visitors: VISITORS_PATH, roles: ROLES_PATH };
	type Section = keyof typeof SECTIONS;

	const readSection = (path: string): Section =>
		path === VISITORS_PATH ? 'visitors' : path === ROLES_PATH ? 'roles' : 'users';

	const shown = $derived(readSection(page.url.pathname));
	/** For the switch, which shouldn't wait until the other section has loaded. */
	const chosen = $derived(readSection($state.eager(page.url.pathname)));
	const showsVisitors = $derived(shown === 'visitors' || (await hasVisitors()));

	function show(section: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		void goto(SECTIONS[section as Section]);
	}
</script>

{#snippet sections()}
	<ToggleGroup.Root type="single" required aria-label={m.section()} bind:value={() => chosen, show}>
		<ToggleGroup.Item value="users">{m.users()}</ToggleGroup.Item>
		{#if showsVisitors}<ToggleGroup.Item value="visitors">{m.visitors()}</ToggleGroup.Item>{/if}
		{#if access.isAdmin}<ToggleGroup.Item value="roles">{m.roles()}</ToggleGroup.Item>{/if}
	</ToggleGroup.Root>
{/snippet}

<AdminPage title={m.users()} status={access.isAdmin || showsVisitors ? sections : undefined} fill>
	{#if shown === 'visitors'}
		<VisitorList />
	{:else if shown === 'roles'}
		<RoleList />
	{:else}
		<UserList />
	{/if}
</AdminPage>
