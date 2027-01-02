<script lang="ts">
	import { ItemList } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import { getLanguage, LANGUAGE_NAMES } from '../../core/language.js';
	import { canSendEmail, getCurrentUser, hasTwoFactor } from '../../remote/auth.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import SettingRow from '../SettingRow.svelte';
	import BackupCodesDialog from './BackupCodesDialog.svelte';
	import EmailDialog from './EmailDialog.svelte';
	import LanguageDialog from './LanguageDialog.svelte';
	import NameDialog from './NameDialog.svelte';
	import PasswordDialog from './PasswordDialog.svelte';
	import TurnOffTwoFactorDialog from './TurnOffTwoFactorDialog.svelte';
	import TwoFactorDialog from './TwoFactorDialog.svelte';

	const user = $derived(await getCurrentUser());
	const canChangeEmail = $derived(await canSendEmail());
	const needsCode = $derived(await hasTwoFactor());

	let dialog = $state.raw<
		| 'name'
		| 'email'
		| 'language'
		| 'password'
		| 'two-factor'
		| 'turn-off-two-factor'
		| 'backup-codes'
	>();
	const close = () => (dialog = undefined);
</script>

<AdminPage title={m.account()}>
	<ItemList.Root card>
		<SettingRow
			title={m.your_name()}
			name={m.your_name_name()}
			value={user.name}
			onchange={() => (dialog = 'name')}
		/>
		<SettingRow
			title={m.email()}
			name={m.email_name()}
			value={canChangeEmail
				? user.email
				: m.email_this_site_cant_send_emails_to({ email: user.email })}
			disabled={!canChangeEmail}
			onchange={() => (dialog = 'email')}
		/>
		<SettingRow
			title={m.language()}
			name={m.language_name()}
			value={LANGUAGE_NAMES[getLanguage()]}
			onchange={() => (dialog = 'language')}
		/>
		<SettingRow
			title={m.password()}
			name={m.password_name()}
			value={m.changing_it_logs_you_out_on_other()}
			onchange={() => (dialog = 'password')}
		/>
		<SettingRow
			title={m.two_factor_authentication()}
			name={m.two_factor_authentication_label()}
			value={needsCode
				? m.on_logging_in_needs_a_code_from()
				: m.off_logging_in_only_needs_your_password()}
			onchange={() => (dialog = needsCode ? 'turn-off-two-factor' : 'two-factor')}
		/>
		{#if needsCode}
			<SettingRow
				title={m.backup_codes()}
				name={m.backup_codes_label()}
				value={m.for_logging_in_without_your_authenticator_app()}
				onchange={() => (dialog = 'backup-codes')}
			/>
		{/if}
	</ItemList.Root>
</AdminPage>

{#if dialog === 'name'}
	<NameDialog name={user.name} onclose={close} />
{:else if dialog === 'email'}
	<EmailDialog onclose={close} />
{:else if dialog === 'language'}
	<LanguageDialog onclose={close} />
{:else if dialog === 'password'}
	<PasswordDialog onclose={close} />
{:else if dialog === 'two-factor'}
	<TwoFactorDialog onclose={close} />
{:else if dialog === 'turn-off-two-factor'}
	<TurnOffTwoFactorDialog onclose={close} />
{:else if dialog === 'backup-codes'}
	<BackupCodesDialog onclose={close} />
{/if}
