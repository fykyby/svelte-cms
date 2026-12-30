<script lang="ts">
	import { Pagination, Posts, Section } from '@fykyby/svelte-ui';
	import { listHref, type BlockProps } from '#lib/index.ts';
	import ListControls from '../components/ListControls.svelte';
	import { sectionProps } from '../section.ts';
	import type { cards as definition } from './cards.ts';

	let { title, cards, settings }: BlockProps<typeof definition> = $props();

	const isList = $derived(settings.layout === 'list');
	const isNarrow = $derived(settings.width === 'narrow');

	/** Three columns only fit in the normal width. */
	const columns = $derived.by(() => {
		if (isList) return '';
		if (isNarrow) return 'lg:[&>div>.grid]:grid-cols-2';
		// The kit centers a single post and makes two of them wider. That suits a list that stays the
		// same, but here they would jump around below the controls while visitors filter.
		return cards.controls ? 'sm:[&>div>.grid]:grid-cols-2 lg:[&>div>.grid]:grid-cols-3' : '';
	});

	/** A list is as wide as a text, unless it has to be in line with the controls or fill the page. */
	const isWide = $derived(!!cards.controls || (isList && settings.width === 'full'));

	const imageSizes = $derived.by(() => {
		if (isList) return '(min-width: 640px) 224px, 100vw';
		return settings.width === 'full'
			? '(min-width: 1024px) 33vw, 100vw'
			: '(min-width: 1024px) 400px, 100vw';
	});
</script>

{#snippet pages()}
	<!-- The page only changes with the list, once the browser has followed the link. -->
	<Pagination.Root
		count={cards.total}
		perPage={cards.perPage}
		bind:page={() => cards.page, () => {}}
		href={(page: number) => listHref({ page })}
	/>
{/snippet}

{#if cards.controls}
	<!-- The space between the controls and the list always stays the same. -->
	<Section.Root {...sectionProps(settings, cards.items.length > 0 && 'pb-12')}>
		{#if title}<Section.Header {title} centered class="mb-16" />{/if}
		<ListControls list={cards} />
	</Section.Root>
{/if}
{#if cards.items.length || !cards.controls}
	<Posts.Root
		{...sectionProps(
			// The section with the controls already has the anchor.
			cards.controls ? { ...settings, anchor: '' } : settings,
			!!cards.controls && 'pt-0',
			isWide && '[&>div>.grid]:max-w-none',
			columns
		)}
		variant={settings.layout}
		card={settings.style === 'card'}
		title={(!cards.controls && title) || undefined}
		posts={cards.items.map(({ title, description, category, date, image, href, linkText }) => ({
			title,
			href: href || undefined,
			description: description || undefined,
			category: category || undefined,
			date: date || undefined,
			details: linkText ? [linkText] : undefined,
			image: image && { ...image, sizes: imageSizes },
			imageAlt: image?.alt
		}))}
		actions={cards.pageCount > 1 ? pages : undefined}
	/>
{/if}
