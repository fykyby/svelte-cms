<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button, EmptyState, Select } from '@fykyby/svelte-ui';
	import ArrowDownUpIcon from '@lucide/svelte/icons/arrow-down-up';
	import SearchXIcon from '@lucide/svelte/icons/search-x';
	import type { Component } from 'svelte';
	import { listHref, type ItemList } from '#lib/index.ts';
	import ListSearch from './ListSearch.svelte';

	interface Option {
		label: string;
		href: string;
		active: boolean;
	}

	interface Props {
		/** The list, as the component gets it. */
		list: ItemList;
	}

	/**
	 * Lets visitors filter, sort and search a list, as far as an editor allows it. It also works
	 * without JavaScript, where links take the place of the menus. Shows nothing if there is nothing
	 * to choose.
	 */
	let { list }: Props = $props();

	/** More options than this don't fit next to each other on a phone. */
	const MAX_IN_ROW = 4;

	const controls = $derived(list.controls);
	const choices = $derived(
		(controls?.filters ?? [])
			.filter(({ kind }) => kind === 'choice')
			.map(({ name, label, value, options }) => ({
				label,
				options: [
					{ label: 'All', href: listHref({ [name]: undefined }), active: value === undefined },
					...options.map(({ value, label, active }) => ({
						label,
						href: listHref({ [name]: value }),
						active
					}))
				]
			}))
	);
	const switches = $derived(controls?.filters.filter(({ kind }) => kind === 'switch') ?? []);
	const orders = $derived(
		(controls?.sort?.options ?? []).map(({ label, value, active }) => ({
			label,
			href: listHref({ sort: value }),
			active
		}))
	);
	/** With several of them, only a menu has room to say what each one is about. */
	const inRow = $derived(
		choices.length === 1 && choices.every(({ options }) => options.length <= MAX_IN_ROW)
	);

	const cleared = $derived(
		listHref({
			search: undefined,
			...Object.fromEntries((controls?.filters ?? []).map(({ name }) => [name, undefined]))
		})
	);

	function follow(href: string | undefined) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- an address of this page
		if (href) void goto(href, { reset: false });
	}
</script>

<!-- Looks like the kit's toggle group, but its options are links. -->
{#snippet row(label: string, options: Option[])}
	<div
		role="group"
		aria-label={label}
		class="flex h-10 items-center gap-0.5 rounded-control glass-thin p-1 max-sm:flex-1"
	>
		{#each options as { label, href, active } (href)}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- an address of this page -->
			<a
				{href}
				aria-current={active ? 'true' : undefined}
				class="inline-flex h-8 flex-1 items-center justify-center rounded-control px-4 text-subhead font-medium whitespace-nowrap text-muted-foreground focus-ring transition-[color,background-color,box-shadow] duration-300 ease-glass hover:text-foreground aria-[current]:bg-secondary aria-[current]:text-foreground aria-[current]:raised"
			>
				{label}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/each}
	</div>
{/snippet}

{#snippet menu(label: string, options: Option[], prefix: string, Icon?: Component)}
	{const selected = $derived(options.findIndex(({ active }) => active))}
	<Select.Root
		type="single"
		bind:value={() => String(selected), (index) => follow(options[Number(index)]?.href)}
	>
		<Select.Trigger aria-label={label} class="max-sm:w-full noscript:hidden">
			<span class="flex min-w-0 items-center gap-2">
				{#if Icon}<Icon class="size-4 text-muted-foreground" />{/if}
				{#if prefix}<span class="text-muted-foreground">{prefix}</span>{/if}
				<span class="truncate">{options[selected]?.label}</span>
			</span>
		</Select.Trigger>
		<Select.Content align="end">
			{#each options as { label }, index (index)}
				<Select.Item value={String(index)} {label}>{label}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
	<noscript>{@render row(label, options)}</noscript>
{/snippet}

{#if controls}
	<!-- Only the list changes, so the page doesn't scroll back to the top. -->
	<div
		data-slot="list-controls"
		data-sveltekit-reset="false"
		class="flex flex-wrap items-center justify-between gap-3"
	>
		{#if choices.length || switches.length}
			<div class="flex flex-wrap items-center gap-3 max-sm:w-full">
				{#each choices as { label, options } (label)}
					{#if inRow}
						{@render row(label, options)}
					{:else}
						{@render menu(label, options, `${label}:`)}
					{/if}
				{/each}
				{#each switches as { name, label, value, options } (name)}
					<!-- Another click turns it off again. -->
					<Button.Root
						href={listHref({ [name]: value === undefined ? options[0]?.value : undefined })}
						variant={value === undefined ? 'outline' : 'default'}
						aria-current={value === undefined ? undefined : 'true'}
					>
						{label}
					</Button.Root>
				{/each}
			</div>
		{/if}
		{#if controls.search || orders.length}
			<div class="flex flex-wrap items-center gap-3 max-lg:w-full">
				{#if controls.search}
					<ListSearch value={controls.search.value} class="w-full sm:w-auto sm:flex-1 lg:w-56" />
				{/if}
				{#if orders.length}{@render menu('Sort by', orders, '', ArrowDownUpIcon)}{/if}
			</div>
		{/if}
	</div>
	<div role="status">
		{#if !list.total}
			<EmptyState.Root class="pt-16">
				<EmptyState.Icon><SearchXIcon /></EmptyState.Icon>
				<EmptyState.Header>
					<EmptyState.Title>Nothing found</EmptyState.Title>
					<EmptyState.Description>Try another search or fewer filters.</EmptyState.Description>
				</EmptyState.Header>
				<EmptyState.Actions>
					<Button.Root href={cleared} variant="outline" data-sveltekit-reset={false}>
						Show all
					</Button.Root>
				</EmptyState.Actions>
			</EmptyState.Root>
		{/if}
	</div>
{/if}
