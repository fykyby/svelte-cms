<script lang="ts">
	import { Sidebar } from '@fykyby/svelte-ui';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { ADMIN_PATH } from '../core/paths.js';
	import { getAdmin } from '../remote/auth.remote.js';
	import AccountMenu from './AccountMenu.svelte';

	let { children }: { children: Snippet } = $props();

	const admin = $derived(await getAdmin());

	const isActive = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(`${href}/pages/`);

	const links = [{ label: 'Pages', href: ADMIN_PATH, icon: FileTextIcon }];
</script>

<!-- Always open on desktop. On small screens it slides in over the page. -->
<Sidebar.Provider shortcut={false}>
	<Sidebar.Root collapsible="none">
		<Sidebar.Content>
			<Sidebar.Group>
				<Sidebar.GroupLabel>Content</Sidebar.GroupLabel>
				<Sidebar.Menu>
					{#each links as { label, href, icon: Icon } (href)}
						<Sidebar.MenuItem>
							<Sidebar.MenuButton {href} isActive={isActive(href)}>
								<Icon />
								<span>{label}</span>
							</Sidebar.MenuButton>
						</Sidebar.MenuItem>
					{/each}
				</Sidebar.Menu>
			</Sidebar.Group>
		</Sidebar.Content>

		<Sidebar.Footer>
			<AccountMenu email={admin.email} />
		</Sidebar.Footer>
	</Sidebar.Root>

	<Sidebar.Inset>
		{@render children()}
	</Sidebar.Inset>
</Sidebar.Provider>
