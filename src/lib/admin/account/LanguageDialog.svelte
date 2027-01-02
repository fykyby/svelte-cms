<script lang="ts">
	import { Button, Dialog, Field, Select } from '@fykyby/svelte-ui';
	import { m } from '../../paraglide/messages.js';
	import {
		getLanguage,
		LANGUAGE_NAMES,
		LANGUAGES,
		languageSchema,
		type Language
	} from '../../core/language.js';
	import { changeLanguage } from '../../remote/auth.remote.js';
	import FormAlerts from '../FormAlerts.svelte';

	let { onclose }: { onclose: () => void } = $props();

	let open = $state(true);
	let language = $state<Language>(getLanguage());

	const uid = $props.id();
	const change = changeLanguage.for(uid);

	const form = change.preflight(languageSchema).enhance(async (form) => {
		if (!(await form.submit().updates()) || !change.result) return;
		// Everything that is on the screen has to be written again.
		location.reload();
	});
</script>

<Dialog.Root bind:open onOpenChangeComplete={() => !open && onclose()}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{m.edit_language_title()}</Dialog.Title>
			<Dialog.Description>{m.language_of_the_admin_panel_only()}</Dialog.Description>
		</Dialog.Header>
		<form {...form} class="grid gap-6" novalidate>
			<FormAlerts issues={change.fields.allIssues()} />
			<Field.Root>
				<Field.Label>{m.language()}</Field.Label>
				<Select.Root
					type="single"
					name={change.fields.language.as('text').name}
					bind:value={language}
				>
					<Select.Trigger class="w-full">{LANGUAGE_NAMES[language]}</Select.Trigger>
					<Select.Content>
						{#each LANGUAGES as value (value)}
							<Select.Item {value} label={LANGUAGE_NAMES[value]}>
								<span lang={value}>{LANGUAGE_NAMES[value]}</span>
							</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field.Root>
			<Dialog.Footer>
				<Button.Root type="submit" loading={!!change.pending}>{m.save()}</Button.Root>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
