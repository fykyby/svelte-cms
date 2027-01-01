<script lang="ts">
	import { ItemList } from '@fykyby/svelte-ui';
	import { canSendEmail, getCurrentUser, hasTwoFactor } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import BackupCodesDialog from './BackupCodesDialog.svelte';
	import EmailDialog from './EmailDialog.svelte';
	import NameDialog from './NameDialog.svelte';
	import PasswordDialog from './PasswordDialog.svelte';
	import TurnOffTwoFactorDialog from './TurnOffTwoFactorDialog.svelte';
	import TwoFactorDialog from './TwoFactorDialog.svelte';

	const user = $derived(await getCurrentUser());
	const canChangeEmail = $derived(await canSendEmail());
	const needsCode = $derived(await hasTwoFactor());

	let dialog = $state.raw<
		'name' | 'email' | 'password' | 'two-factor' | 'turn-off-two-factor' | 'backup-codes'
	>();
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
		<SettingRow
			title="Two-Factor Authentication"
			name="two-factor authentication"
			value={needsCode
				? 'On: logging in needs a code from your authenticator app'
				: 'Off: logging in only needs your password'}
			onchange={() => (dialog = needsCode ? 'turn-off-two-factor' : 'two-factor')}
		/>
		{#if needsCode}
			<SettingRow
				title="Backup Codes"
				name="backup codes"
				value="For logging in without your authenticator app"
				onchange={() => (dialog = 'backup-codes')}
			/>
		{/if}
	</ItemList.Root>
</AdminPage>

{#if dialog === 'name'}
	<NameDialog name={user.name} onclose={close} />
{:else if dialog === 'email'}
	<EmailDialog onclose={close} />
{:else if dialog === 'password'}
	<PasswordDialog onclose={close} />
{:else if dialog === 'two-factor'}
	<TwoFactorDialog onclose={close} />
{:else if dialog === 'turn-off-two-factor'}
	<TurnOffTwoFactorDialog onclose={close} />
{:else if dialog === 'backup-codes'}
	<BackupCodesDialog onclose={close} />
{/if}
