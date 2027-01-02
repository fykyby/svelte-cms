<script lang="ts">
	import { ItemList } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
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
		[verification.google && 'Google', verification.bing && 'Bing'].filter(Boolean).join(m.and())
	);

	let dialog = $state.raw<
		'search-engines' | 'identity' | 'share-image' | 'verification' | 'ai-training' | undefined
	>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title={m.seo_settings()}>
	<ItemList.Root card>
		<SettingRow
			title={m.search_engines()}
			name={m.search_engines_label()}
			value={indexed ? m.on_they_can_list_every_page_that() : m.off_the_whole_site_is_hidden_from()}
			onchange={() => (dialog = 'search-engines')}
		/>
		<SettingRow
			title={m.identity()}
			name={m.identity_to_edit()}
			value={identity.name || m.none_search_engines_and_shared_links_have()}
			onchange={() => (dialog = 'identity')}
		/>
		<SettingRow
			title={m.sharing_image()}
			name={m.sharing_image_label()}
			value={sharing ? sharing.name : m.none_links_to_pages_without_an_image()}
			onchange={() => (dialog = 'share-image')}
		/>
		<SettingRow
			title={m.verification_codes_title()}
			name={m.verification_codes_name()}
			value={verified ? m.for({ verified }) : m.none_only_needed_for_tools_like_google()}
			onchange={() => (dialog = 'verification')}
		/>
		<SettingRow
			title={m.ai_training_title()}
			name={m.ai_training_name()}
			value={blockAiTraining
				? m.blocked_crawlers_are_asked_not_to_collect()
				: m.allowed_crawlers_can_collect_texts_to_train()}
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
