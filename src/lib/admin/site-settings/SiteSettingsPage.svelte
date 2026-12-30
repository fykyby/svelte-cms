<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { getSiteSettings } from '../../remote/admin-site-settings.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import NotFoundPageDialog from './NotFoundPageDialog.svelte';

	const { notFoundPage } = $derived(await getSiteSettings());

	let dialog = $state.raw<'not-found'>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title="Site settings">
	<ItemList.Root card>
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
	</ItemList.Root>
</AdminPage>

{#if dialog === 'not-found'}
	<NotFoundPageDialog current={notFoundPage?.id} onclose={close} />
{/if}
