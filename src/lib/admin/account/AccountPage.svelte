<script lang="ts">
	import { Button, ItemList } from '@fykyby/svelte-ui';
	import { canSendEmail, getCurrentUser } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import EmailDialog from './EmailDialog.svelte';
	import NameDialog from './NameDialog.svelte';
	import PasswordDialog from './PasswordDialog.svelte';

	const user = $derived(await getCurrentUser());
	const canChangeEmail = $derived(await canSendEmail());

	let dialog = $state.raw<'name' | 'email' | 'password'>();
	const close = () => (dialog = undefined);
</script>

{#snippet item(title: string, value: string, name: 'name' | 'email' | 'password', disabled = false)}
	<ItemList.Item>
		<ItemList.Content class="min-w-0">
			<ItemList.Title>{title}</ItemList.Title>
			<ItemList.Description class="truncate">{value}</ItemList.Description>
		</ItemList.Content>
		<ItemList.Actions>
			<Button.Root
				variant="outline"
				aria-label="Change {name}"
				{disabled}
				onclick={() => (dialog = name)}
			>
				Change
			</Button.Root>
		</ItemList.Actions>
	</ItemList.Item>
{/snippet}

<AdminPage title="Account">
	<ItemList.Root card>
		{@render item('Name', user.name, 'name')}
		{@render item(
			'Email',
			canChangeEmail ? user.email : `${user.email} (this site can't send emails to change it)`,
			'email',
			!canChangeEmail
		)}
		{@render item('Password', 'Changing it logs you out on other devices', 'password')}
	</ItemList.Root>
</AdminPage>

{#if dialog === 'name'}
	<NameDialog name={user.name} onclose={close} />
{:else if dialog === 'email'}
	<EmailDialog onclose={close} />
{:else if dialog === 'password'}
	<PasswordDialog onclose={close} />
{/if}
