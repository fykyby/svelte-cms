<script lang="ts">
	import { DropdownMenu, Sidebar, toggleTheme } from '@fykyby/svelte-ui';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import CircleUserIcon from '@lucide/svelte/icons/circle-user';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { SETTINGS_PATH } from '../core/paths.js';
	import { signOut } from '../remote/auth.remote.js';

	let { email }: { email: string } = $props();

	let signOutForm: HTMLFormElement;
</script>

<!-- Outside the menu, which is gone by the time the form is sent. -->
<form {...signOut} bind:this={signOutForm} hidden></form>

<Sidebar.Menu>
	<Sidebar.MenuItem>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Sidebar.MenuButton {...props}>
						<CircleUserIcon />
						<span class="truncate">{email}</span>
						<ChevronsUpDownIcon class="ml-auto" />
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<!-- The sidebar's rows are 8px from the window's edge. The default of 12px would push the
			     menu out of line with its button. -->
			<DropdownMenu.Content
				side="top"
				align="start"
				collisionPadding={8}
				class="w-(--bits-dropdown-menu-anchor-width)"
			>
				<DropdownMenu.Item>
					{#snippet child({ props })}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route -->
						<a {...props} href={SETTINGS_PATH}><SettingsIcon /> Settings</a>
					{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => toggleTheme()}>
					<SunIcon class="dark:hidden" />
					<MoonIcon class="hidden dark:block" />
					Toggle theme
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item onSelect={() => signOutForm.requestSubmit()}>
					<LogOutIcon /> Log out
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Sidebar.MenuItem>
</Sidebar.Menu>
