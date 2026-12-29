<script lang="ts">
	import { Button, EmptyState, Header, ThemeToggle } from '@fykyby/svelte-ui';
	import { ADMIN_PATH } from '../core/paths.js';
	import { getAdmin, signOut } from '../remote/auth.remote.js';

	const admin = $derived(await getAdmin());
</script>

<svelte:head>
	<title>Admin</title>
</svelte:head>

<Header.Root>
	<Header.Brand href={ADMIN_PATH}>Admin</Header.Brand>
	<Header.Actions>
		<ThemeToggle.Root />
		<form {...signOut}>
			<Button.Root type="submit" variant="outline" loading={!!signOut.pending}>Log out</Button.Root>
		</form>
	</Header.Actions>
</Header.Root>

<main class="page-container py-(--section-y)">
	<EmptyState.Root>
		<EmptyState.Header>
			<EmptyState.Title level={1}>Welcome, {admin.name}</EmptyState.Title>
			<EmptyState.Description>
				You are logged in as {admin.email}. There is nothing to manage here yet.
			</EmptyState.Description>
		</EmptyState.Header>
	</EmptyState.Root>
</main>
