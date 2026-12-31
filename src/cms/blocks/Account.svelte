<script lang="ts">
	import type { BlockProps } from '#lib/index.ts';
	import AccountSettings from '../components/account/AccountSettings.svelte';
	import ConfirmEmailForm from '../components/account/ConfirmEmailForm.svelte';
	import CreateAccountForm from '../components/account/CreateAccountForm.svelte';
	import ForgotPasswordForm from '../components/account/ForgotPasswordForm.svelte';
	import LogInForm from '../components/account/LogInForm.svelte';
	import NewPasswordForm from '../components/account/NewPasswordForm.svelte';
	import SignUpForm from '../components/account/SignUpForm.svelte';
	import FormSection from '../components/FormSection.svelte';
	import { sectionProps } from '../section.ts';
	import type { account } from './account.ts';

	let { form, title, description, settings }: BlockProps<typeof account> = $props();

	const forms = {
		'log in': LogInForm,
		'sign up': SignUpForm,
		'create account': CreateAccountForm,
		'forgot password': ForgotPasswordForm,
		'new password': NewPasswordForm,
		'confirm email': ConfirmEmailForm,
		settings: AccountSettings
	};
	const Form = $derived(forms[form]);
</script>

<FormSection {title} {description} {...sectionProps(settings)}>
	<Form />
</FormSection>
