<script lang="ts">
	import { Button } from '@fykyby/svelte-ui';
	import type { Component } from 'svelte';

	interface Props extends Omit<Button.ButtonProps, 'children' | 'child' | 'size' | 'class'> {
		label: string;
		Icon: Component;
	}

	/** Only an icon on phones, so that all buttons of an editor fit next to each other. */
	let { label, Icon, variant = 'outline', ...rest }: Props = $props();
</script>

<Button.Root
	{variant}
	title={label}
	class="max-sm:w-10 max-sm:px-0 max-sm:has-data-[icon=inline-start]:pl-0"
	{...rest}
>
	<Icon data-icon="inline-start" /> <span class="max-sm:sr-only">{label}</span>
</Button.Root>
