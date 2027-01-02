<script lang="ts">
	import { Field, Select, Switch, Textarea } from '@fykyby/svelte-ui';
	import { untrack, type Snippet } from 'svelte';
	import { findCollection, type CmsConfig } from '../../core/config.js';
	import { getPathRelations } from '../../core/item-paths.js';
	import type { PageSettings } from '../../core/page-settings.js';
	import type { createPage } from '../../remote/admin-pages.remote.js';
	import { hasPageCache } from '../../remote/admin-site-settings.remote.js';
	import { hasVisitors } from '../../remote/admin-users.remote.js';
	import MediaControl from '../editor/MediaControl.svelte';
	import FormField from '../FormField.svelte';
	import SearchPreview from '../seo/SearchPreview.svelte';
	import SharePreview from '../seo/SharePreview.svelte';

	interface Props {
		fields: Pick<
			(typeof createPage)['fields'],
			| 'path'
			| 'title'
			| 'description'
			| 'layout'
			| 'index'
			| 'loginRequired'
			| 'skipCache'
			| 'image'
		>;
		config: CmsConfig;
		/** The collection whose items the page shows. */
		collection: string | null;
		/** What is filled in at first. */
		page?: PageSettings;
		/** Whether the page doesn't exist yet. */
		isNew?: boolean;
	}

	let { fields, config, collection, page, isNew = !page }: Props = $props();

	const layouts = $derived(
		config.layouts.map(({ definition: { name, label } }) => ({ value: name, label }))
	);
	const pathRelations = $derived.by(() => {
		const definition = collection && findCollection(config, collection);
		return definition ? getPathRelations(definition).map((name) => `[${name}]`) : [];
	});
	const pathHelp = $derived(
		[
			!isNew && 'A new path works right away, and the old one stops working.',
			collection && isNew
				? 'Such as /posts/[slug]. The slug or ID of each item takes the place of [slug].'
				: undefined,
			pathRelations.length > 0 &&
				`Items it points to can be parts of it too: ${pathRelations.join(', ')}.`,
			!collection && isNew && 'Such as /about, or / for the home page.'
		]
			.filter(Boolean)
			.join(' ')
	);
	let layout = $state(untrack(() => page?.layout ?? layouts[0]?.value ?? ''));
	let index = $state(untrack(() => page?.index ?? true));
	let loginRequired = $state(untrack(() => page?.loginRequired ?? false));
	/** Can be turned off even if the site no longer has accounts. */
	const canRequireLogin = $derived(untrack(() => page?.loginRequired) || (await hasVisitors()));
	let skipCache = $state(untrack(() => page?.skipCache ?? false));
	/** Can be turned off even if the app no longer has the cache. */
	const canSkipCache = $derived(untrack(() => page?.skipCache) || (await hasPageCache()));
	let image = $state(untrack(() => page?.image ?? ''));
</script>

{#snippet section(title: string, fields: Snippet, preview?: Snippet)}
	<section class="grid grid-cols-1 gap-4 not-first:border-t not-first:pt-6">
		<h3 class="text-headline">{title}</h3>
		<!-- What is typed on the left, and how others see it on the right. -->
		<div class={['grid grid-cols-1 gap-6', preview && 'md:grid-cols-2 md:gap-8']}>
			<div class="grid grid-cols-1 content-start gap-6">{@render fields()}</div>
			{#if preview}<div class="grid grid-cols-1 content-start">{@render preview()}</div>{/if}
		</div>
	</section>
{/snippet}

{#snippet basics()}
	<FormField
		label="Path"
		description={pathHelp}
		{...fields.path.as('text', page?.path)}
		issues={fields.path.issues()}
	/>
	<Field.Root>
		<Field.Label>Layout</Field.Label>
		<Select.Root type="single" name={fields.layout.as('text').name} bind:value={layout}>
			<Select.Trigger class="w-full">
				{layouts.find(({ value }) => value === layout)?.label ?? 'Choose a layout'}
			</Select.Trigger>
			<Select.Content>
				{#each layouts as { value, label } (value)}
					<Select.Item {value} {label}>{label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
		<Field.Error errors={fields.layout.issues()?.map(({ message }) => message)} />
	</Field.Root>
	{#if canRequireLogin}
		<Field.Root>
			<div class="flex items-center gap-3">
				<Switch.Root name={fields.loginRequired.as('checkbox').name} bind:checked={loginRequired} />
				<Field.Label>Only for logged-in visitors</Field.Label>
			</div>
			<Field.Description>
				{#if collection}
					Everyone else has to log in to see an item. Lists on other pages still show what is in
					them.
				{:else}
					Everyone else has to log in first. Search engines can't list it.
				{/if}
			</Field.Description>
		</Field.Root>
	{/if}
	{#if canSkipCache}
		<Field.Root>
			<div class="flex items-center gap-3">
				<Switch.Root name={fields.skipCache.as('checkbox').name} bind:checked={skipCache} />
				<Field.Label>Disable cache</Field.Label>
			</div>
		</Field.Root>
	{/if}
{/snippet}

{#snippet search()}
	<FormField
		label="Title"
		description={collection
			? 'Only for items without a title of their own.'
			: "Shown in the browser's tab and in search results."}
		{...fields.title.as('text', page?.title)}
		issues={fields.title.issues()}
	/>
	<Field.Root>
		<Field.Label>Description</Field.Label>
		<Textarea.Root {...fields.description.as('text', page?.description)} />
		<Field.Description>
			{#if collection}
				Optional. Only for items without a description of their own.
			{:else}
				Optional. A sentence or two for search results, in at most about 160 characters.
			{/if}
		</Field.Description>
		<Field.Error errors={fields.description.issues()?.map(({ message }) => message)} />
	</Field.Root>
	<Field.Root>
		<div class="flex items-center gap-3">
			<Switch.Root name={fields.index.as('checkbox').name} bind:checked={index} />
			<Field.Label>Show in search engines</Field.Label>
		</div>
		<Field.Description>
			{#if collection}
				Turn it off to hide all items of the collection.
			{:else}
				Turn it off for pages that people shouldn't find in search results, such as a thank-you
				page.
			{/if}
		</Field.Description>
	</Field.Root>
{/snippet}

{#snippet searchPreview()}
	{#if index && !loginRequired}
		<SearchPreview
			{config}
			path={fields.path.value() ?? page?.path ?? ''}
			title={fields.title.value() ?? page?.title ?? ''}
			description={fields.description.value() ?? page?.description ?? ''}
			{layout}
		/>
	{/if}
{/snippet}

{#snippet sharing()}
	<div class="grid content-start gap-2">
		<input type="hidden" name={fields.image.as('text').name} value={image} />
		<MediaControl
			kind="image"
			label="Image for shared links"
			bind:value={image}
			issues={fields.image.issues()?.map(({ message }) => message)}
		/>
		<p class="text-footnote text-muted-foreground">
			{collection
				? 'Optional. Only for items without an image of their own.'
				: 'Optional. Shown when someone shares the page. Without it, that is the image of the site.'}
		</p>
	</div>
{/snippet}

{#snippet sharePreview()}
	<SharePreview
		title={fields.title.value() ?? page?.title ?? ''}
		description={fields.description.value() ?? page?.description ?? ''}
		{image}
	/>
{/snippet}

<!-- The items of a collection each have their own previews. -->
{@render section('Page', basics)}
{@render section('Search Results', search, collection ? undefined : searchPreview)}
{@render section('Shared Links', sharing, collection ? undefined : sharePreview)}
