<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import { getLanguage, LANGUAGE_NAMES, LANGUAGES } from '../../core/language.js';
	import { changeLanguage } from '../../remote/auth.remote.js';

	/** The other languages, in their own words, for those who don't understand this one. */
	const others = LANGUAGES.filter((language) => language !== getLanguage());

	const form = changeLanguage.enhance(async (form) => {
		if ((await form.submit().updates()) && changeLanguage.result) location.reload();
	});
</script>

<form {...form} class="flex justify-center gap-2">
	{#each others as language (language)}
		<Button.Root
			{...changeLanguage.fields.language.as('submit', language)}
			variant="ghost"
			size="sm"
			lang={language}
			disabled={!!changeLanguage.pending}
		>
			{LANGUAGE_NAMES[language]}
		</Button.Root>
	{/each}
</form>
