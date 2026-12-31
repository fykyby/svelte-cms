<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { getSiteSettings } from '../../remote/admin-site-settings.remote.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import FaviconDialog from './FaviconDialog.svelte';
	import MaintenanceDialog from './MaintenanceDialog.svelte';
	import NotFoundPageDialog from './NotFoundPageDialog.svelte';
	import SearchEnginesDialog from './SearchEnginesDialog.svelte';

	const { notFoundPage, favicon, maintenance, indexed } = $derived(await getSiteSettings());
	const icon = $derived(favicon && (await getMedia(favicon)));

	let dialog = $state.raw<'favicon' | 'not-found' | 'search-engines' | 'maintenance'>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title="Settings">
	<ItemList.Root card>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Favicon</ItemList.Title>
				<ItemList.Description class="truncate">
					{icon ? icon.name : 'None: browsers show the icon of the app, if it has one'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change favicon"
					onclick={() => (dialog = 'favicon')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Not found page</ItemList.Title>
				<ItemList.Description>
					{#if !notFoundPage}
						None: visitors get a plain error for addresses that lead nowhere
					{:else if notFoundPage.status === 'draft'}
						{notFoundPage.path} (not used until it is published)
					{:else}
						{notFoundPage.path}
					{/if}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change not found page"
					onclick={() => (dialog = 'not-found')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Search engines</ItemList.Title>
				<ItemList.Description>
					{indexed
						? 'On: they can list every page that is not hidden in its own settings'
						: 'Off: the whole site is hidden from them'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change search engines"
					onclick={() => (dialog = 'search-engines')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Maintenance mode</ItemList.Title>
				<ItemList.Description>
					{maintenance.enabled
						? `On: visitors get “${maintenance.title}” instead of the site`
						: 'Off: visitors see the site'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change maintenance mode"
					onclick={() => (dialog = 'maintenance')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
	</ItemList.Root>
</AdminPage>

{#if dialog === 'favicon'}
	<FaviconDialog current={favicon} onclose={close} />
{:else if dialog === 'not-found'}
	<NotFoundPageDialog current={notFoundPage?.id} onclose={close} />
{:else if dialog === 'search-engines'}
	<SearchEnginesDialog current={indexed} onclose={close} />
{:else if dialog === 'maintenance'}
	<MaintenanceDialog current={maintenance} onclose={close} />
{/if}
