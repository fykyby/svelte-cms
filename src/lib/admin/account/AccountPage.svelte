<script lang="ts">
	import { ItemList } from '@fykyby/svelte-ui';
	import { canSendEmail, getCurrentUser } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import EmailDialog from './EmailDialog.svelte';
	import NameDialog from './NameDialog.svelte';
	import PasswordDialog from './PasswordDialog.svelte';

	const user = $derived(await getCurrentUser());
	const canChangeEmail = $derived(await canSendEmail());

	let dialog = $state.raw<'name' | 'email' | 'password'>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title="Account">
	<ItemList.Root card>
		<SettingRow title="Name" name="name" value={user.name} onchange={() => (dialog = 'name')} />
		<SettingRow
			title="Email"
			name="email"
			value={canChangeEmail
				? user.email
				: `${user.email} (this site can't send emails to change it)`}
			disabled={!canChangeEmail}
			onchange={() => (dialog = 'email')}
		/>
		<SettingRow
			title="Password"
			name="password"
			value="Changing it logs you out on other devices"
			onchange={() => (dialog = 'password')}
		/>
	</ItemList.Root>
</AdminPage>

{#if dialog === 'name'}
	<NameDialog name={user.name} onclose={close} />
{:else if dialog === 'email'}
	<EmailDialog onclose={close} />
{:else if dialog === 'password'}
	<PasswordDialog onclose={close} />
{/if}
