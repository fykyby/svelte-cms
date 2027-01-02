<script lang="ts">
	import { Field, Select, Switch, Textarea } from '@fykyby/svelte-ui';
	import { untrack, type Snippet } from 'svelte';
	import { m } from '../../paraglide/messages.js';
	import { getLabel } from '../../core/labels.js';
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
		config.layouts.map(({ definition }) => ({
			value: definition.name,
			label: getLabel(definition)
		}))
	);
	const pathRelations = $derived.by(() => {
		const definition = collection && findCollection(config, collection);
		return definition ? getPathRelations(definition).map((name) => `[${name}]`) : [];
	});
	const pathHelp = $derived(
		[
			!isNew && m.a_new_path_works_right_away_and(),
			collection && isNew ? m.such_as_posts_slug_the_slug_or() : undefined,
			pathRelations.length > 0 &&
				m.items_it_points_to_can_be_parts({ names: pathRelations.join(', ') }),
			!collection && isNew && m.such_as_about_or_for_the_home()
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
		label={m.path()}
		description={pathHelp}
		{...fields.path.as('text', page?.path)}
		issues={fields.path.issues()}
	/>
	<Field.Root>
		<Field.Label>{m.layout_label()}</Field.Label>
		<Select.Root type="single" name={fields.layout.as('text').name} bind:value={layout}>
			<Select.Trigger class="w-full">
				{layouts.find(({ value }) => value === layout)?.label ?? m.choose_a_layout()}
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
				<Field.Label>{m.only_for_logged_in_visitors()}</Field.Label>
			</div>
			<Field.Description>
				{#if collection}
					{m.everyone_else_has_to_log_in_to()}
				{:else}
					{m.everyone_else_has_to_log_in_first()}
				{/if}
			</Field.Description>
		</Field.Root>
	{/if}
	{#if canSkipCache}
		<Field.Root>
			<div class="flex items-center gap-3">
				<Switch.Root name={fields.skipCache.as('checkbox').name} bind:checked={skipCache} />
				<Field.Label>{m.disable_cache()}</Field.Label>
			</div>
		</Field.Root>
	{/if}
{/snippet}

{#snippet search()}
	<FormField
		label={m.title()}
		description={collection
			? m.only_for_items_without_a_title_of()
			: m.shown_in_the_browsers_tab_and_in()}
		{...fields.title.as('text', page?.title)}
		issues={fields.title.issues()}
	/>
	<Field.Root>
		<Field.Label>{m.description()}</Field.Label>
		<Textarea.Root {...fields.description.as('text', page?.description)} />
		<Field.Description>
			{#if collection}
				{m.optional_only_for_items_without_a_description()}
			{:else}
				{m.optional_a_sentence_or_two_for_search()}
			{/if}
		</Field.Description>
		<Field.Error errors={fields.description.issues()?.map(({ message }) => message)} />
	</Field.Root>
	<Field.Root>
		<div class="flex items-center gap-3">
			<Switch.Root name={fields.index.as('checkbox').name} bind:checked={index} />
			<Field.Label>{m.show_in_search_engines()}</Field.Label>
		</div>
		<Field.Description>
			{#if collection}
				{m.turn_it_off_to_hide_all_items()}
			{:else}
				{m.turn_it_off_for_pages_that_people()}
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
			label={m.image_for_shared_links()}
			bind:value={image}
			issues={fields.image.issues()?.map(({ message }) => message)}
		/>
		<p class="text-footnote text-muted-foreground">
			{collection
				? m.optional_only_for_items_without_an_image()
				: m.optional_shown_when_someone_shares_the_page()}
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
{@render section(m.page(), basics)}
{@render section(m.search_results(), search, collection ? undefined : searchPreview)}
{@render section(m.shared_links(), sharing, collection ? undefined : sharePreview)}
