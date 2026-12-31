<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SITE_SETTINGS_PATH } from '../../core/paths.js';
	import { GOOGLE_LOGIN_RESULTS } from '../../core/search-performance.js';
	import { getSiteSettings } from '../../remote/admin-site-settings.remote.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import { getSearchConnection } from '../../remote/admin-search.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SearchConnectionDialog from '../search/SearchConnectionDialog.svelte';
	import AiTrainingDialog from './AiTrainingDialog.svelte';
	import FaviconDialog from './FaviconDialog.svelte';
	import HomeLabelDialog from './HomeLabelDialog.svelte';
	import IdentityDialog from './IdentityDialog.svelte';
	import LocationsDialog from './LocationsDialog.svelte';
	import MaintenanceDialog from './MaintenanceDialog.svelte';
	import NotFoundPageDialog from './NotFoundPageDialog.svelte';
	import SearchEnginesDialog from './SearchEnginesDialog.svelte';
	import ShareImageDialog from './ShareImageDialog.svelte';
	import VerificationDialog from './VerificationDialog.svelte';

	const { notFoundPage, favicon, maintenance, indexed, ...settings } = $derived(
		await getSiteSettings()
	);
	const { identity, logo, shareImage, verification, blockAiTraining, homeLabel, locations } =
		$derived(settings);
	const connection = $derived(await getSearchConnection());
	const searchAction = $derived(
		connection.kind === undefined ? 'Set up' : connection.account ? 'Change' : 'Connect'
	);
	const searchText = $derived.by(() => {
		const { account, property } = connection;
		if (!account)
			return 'Not connected: the admin panel can show how people find the site in Google';
		return property ? `${property}, with ${account}` : `Choose a site of ${account}`;
	});
	const icon = $derived(favicon && (await getMedia(favicon)));
	const sharing = $derived(shareImage && (await getMedia(shareImage)));
	const verified = $derived(
		[verification.google && 'Google', verification.bing && 'Bing'].filter(Boolean).join(' and ')
	);

	/** Set when Google sends an admin back. */
	const loginResult = $derived(
		GOOGLE_LOGIN_RESULTS.find((result) => result === page.url.searchParams.get('google'))
	);

	let dialog = $state.raw<
		| 'identity'
		| 'locations'
		| 'favicon'
		| 'share-image'
		| 'not-found'
		| 'breadcrumbs'
		| 'search-engines'
		| 'verification'
		| 'search-console'
		| 'ai-training'
		| 'maintenance'
		| undefined
	>(untrack(() => (loginResult ? 'search-console' : undefined)));
	const close = () => (dialog = undefined);

	function closeConnection() {
		close();
		// Loading the page again would otherwise open it again.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route
		if (loginResult) void goto(SITE_SETTINGS_PATH, { replaceState: true });
	}
</script>

<AdminPage title="Settings">
	<ItemList.Root card>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Identity</ItemList.Title>
				<ItemList.Description class="truncate">
					{identity.name || 'None: search engines and shared links have no name for the site'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change identity"
					onclick={() => (dialog = 'identity')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Locations</ItemList.Title>
				<ItemList.Description class="truncate">
					{locations.map(({ name, city }) => name || city).join(', ') ||
						'None: only needed if customers come to you'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change locations"
					onclick={() => (dialog = 'locations')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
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
				<ItemList.Title>Sharing image</ItemList.Title>
				<ItemList.Description class="truncate">
					{sharing ? sharing.name : 'None: links to pages without an image are shown without one'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change sharing image"
					onclick={() => (dialog = 'share-image')}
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
				<ItemList.Title>Breadcrumbs</ItemList.Title>
				<ItemList.Description class="truncate">
					They start with “{homeLabel}”
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change breadcrumbs"
					onclick={() => (dialog = 'breadcrumbs')}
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
				<ItemList.Title>Verification codes</ItemList.Title>
				<ItemList.Description class="truncate">
					{verified ? `For ${verified}` : 'None: only needed for tools like Google Search Console'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change verification codes"
					onclick={() => (dialog = 'verification')}
				>
					Change
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>Google Search Console</ItemList.Title>
				<ItemList.Description class="truncate">
					{searchText}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="{searchAction} Google Search Console"
					onclick={() => (dialog = 'search-console')}
				>
					{searchAction}
				</Button.Root>
			</ItemList.Actions>
		</ItemList.Item>
		<ItemList.Item>
			<ItemList.Content class="min-w-0">
				<ItemList.Title>AI training</ItemList.Title>
				<ItemList.Description class="truncate">
					{blockAiTraining
						? 'Blocked: crawlers are asked not to collect texts to train AI models'
						: 'Allowed: crawlers can collect texts to train AI models'}
				</ItemList.Description>
			</ItemList.Content>
			<ItemList.Actions>
				<Button.Root
					variant="outline"
					aria-label="Change AI training"
					onclick={() => (dialog = 'ai-training')}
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

{#if dialog === 'identity'}
	<IdentityDialog {identity} {logo} onclose={close} />
{:else if dialog === 'locations'}
	<LocationsDialog current={locations} onclose={close} />
{:else if dialog === 'share-image'}
	<ShareImageDialog current={shareImage} onclose={close} />
{:else if dialog === 'breadcrumbs'}
	<HomeLabelDialog current={homeLabel} onclose={close} />
{:else if dialog === 'verification'}
	<VerificationDialog current={verification} onclose={close} />
{:else if dialog === 'search-console'}
	<SearchConnectionDialog result={loginResult} onclose={closeConnection} />
{:else if dialog === 'ai-training'}
	<AiTrainingDialog current={blockAiTraining} onclose={close} />
{:else if dialog === 'favicon'}
	<FaviconDialog current={favicon} onclose={close} />
{:else if dialog === 'not-found'}
	<NotFoundPageDialog current={notFoundPage?.id} onclose={close} />
{:else if dialog === 'search-engines'}
	<SearchEnginesDialog current={indexed} onclose={close} />
{:else if dialog === 'maintenance'}
	<MaintenanceDialog current={maintenance} onclose={close} />
{/if}
