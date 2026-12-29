<script lang="ts">
	import { cn, InputGroup } from '@fykyby/svelte-ui';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { onDestroy } from 'svelte';
	import { MAX_SEARCH_LENGTH } from '../core/pagination.js';

	interface Props {
		label: string;
		text: string;
		/** Called shortly after the typing stops. */
		onsearch: (search: string) => void;
		class?: string;
	}

	let { label, text = $bindable(), onsearch, class: className }: Props = $props();

	let timer: ReturnType<typeof setTimeout>;
	function searchSoon() {
		clearTimeout(timer);
		timer = setTimeout(() => onsearch(text.trim()), 250);
	}
	onDestroy(() => clearTimeout(timer));
</script>

<InputGroup.Root class={cn('max-w-sm flex-1', className)}>
	<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
	<InputGroup.Input
		type="search"
		placeholder={label}
		aria-label={label}
		maxlength={MAX_SEARCH_LENGTH}
		bind:value={text}
		oninput={searchSoon}
	/>
</InputGroup.Root>
