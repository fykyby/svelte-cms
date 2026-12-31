<script lang="ts">
	import type { BlockProps } from '#lib/index.ts';
	import LogInForm from '../components/account/LogInForm.svelte';
	import ResetPasswordForm from '../components/account/ResetPasswordForm.svelte';
	import SignUpForm from '../components/account/SignUpForm.svelte';
	import AccountSettings from '../components/account/AccountSettings.svelte';
	import FormSection from '../components/FormSection.svelte';
	import { sectionProps } from '../section.ts';
	import type { account } from './account.ts';

	let { form, title, description, settings }: BlockProps<typeof account> = $props();

	const forms = {
		'log in': LogInForm,
		'sign up': SignUpForm,
		'reset password': ResetPasswordForm,
		'your account': AccountSettings
	};
	const Form = $derived(forms[form]);
</script>

<FormSection {title} {description} {...sectionProps(settings)}>
	<Form />
</FormSection>
