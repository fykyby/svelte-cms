<script lang="ts">
	import { ItemList } from '@fykyby/svelte-ui';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import { getSiteSettings } from '../../remote/admin-site-settings.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import AiTrainingDialog from './AiTrainingDialog.svelte';
	import IdentityDialog from './IdentityDialog.svelte';
	import SearchEnginesDialog from './SearchEnginesDialog.svelte';
	import ShareImageDialog from './ShareImageDialog.svelte';
	import VerificationDialog from './VerificationDialog.svelte';

	const { indexed, identity, logo, shareImage, verification, blockAiTraining } = $derived(
		await getSiteSettings()
	);
	const sharing = $derived(shareImage && (await getMedia(shareImage)));
	const verified = $derived(
		[verification.google && 'Google', verification.bing && 'Bing'].filter(Boolean).join(' and ')
	);

	let dialog = $state.raw<
		'search-engines' | 'identity' | 'share-image' | 'verification' | 'ai-training' | undefined
	>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title="SEO Settings">
	<p class="max-w-prose text-subhead text-muted-foreground">
		What search engines, shared links and crawlers get for the whole site. Each page has its own
		title, description and image in its settings.
	</p>
	<ItemList.Root card>
		<SettingRow
			title="Search Engines"
			name="search engines"
			value={indexed
				? 'On: they can list every page that is not hidden in its own settings'
				: 'Off: the whole site is hidden from them'}
			onchange={() => (dialog = 'search-engines')}
		/>
		<SettingRow
			title="Identity"
			name="identity"
			value={identity.name || 'None: search engines and shared links have no name for the site'}
			onchange={() => (dialog = 'identity')}
		/>
		<SettingRow
			title="Sharing Image"
			name="sharing image"
			value={sharing ? sharing.name : 'None: links to pages without an image are shown without one'}
			onchange={() => (dialog = 'share-image')}
		/>
		<SettingRow
			title="Verification Codes"
			name="verification codes"
			value={verified
				? `For ${verified}`
				: 'None: only needed for tools like Google Search Console'}
			onchange={() => (dialog = 'verification')}
		/>
		<SettingRow
			title="AI Training"
			name="AI training"
			value={blockAiTraining
				? 'Blocked: crawlers are asked not to collect texts to train AI models'
				: 'Allowed: crawlers can collect texts to train AI models'}
			onchange={() => (dialog = 'ai-training')}
		/>
	</ItemList.Root>
</AdminPage>

{#if dialog === 'search-engines'}
	<SearchEnginesDialog current={indexed} onclose={close} />
{:else if dialog === 'identity'}
	<IdentityDialog {identity} {logo} onclose={close} />
{:else if dialog === 'share-image'}
	<ShareImageDialog current={shareImage} onclose={close} />
{:else if dialog === 'verification'}
	<VerificationDialog current={verification} onclose={close} />
{:else if dialog === 'ai-training'}
	<AiTrainingDialog current={blockAiTraining} onclose={close} />
{/if}
