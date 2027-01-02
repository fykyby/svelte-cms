<script lang="ts">
	import { Strings } from '@fykyby/svelte-ui';
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import { getLanguage, type Language } from '../core/language.js';
	import { getKitStrings } from './kit-strings.js';

	interface Props {
		/** Whether the rest of the page is in this language too. That of a preview is the site's. */
		wholePage?: boolean;
		children: Snippet<[language: Language]>;
	}

	/** Shows the kit's own texts in the language of the admin panel, and tells the browser which it is. */
	let { wholePage = true, children }: Props = $props();

	// Logging in can change it, which leads to another page without loading the whole of it.
	const language = $derived((page.url.href, getLanguage()));
	const strings = $derived((page.url.href, getKitStrings()));

	$effect(() => {
		if (!wholePage) return;
		const { documentElement: root } = document;
		const before = root.lang;
		root.lang = language;
		return () => (root.lang = before);
	});
</script>

<Strings.Provider {strings}>{@render children(language)}</Strings.Provider>
