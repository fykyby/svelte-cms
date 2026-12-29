<script lang="ts">
	import {
		groupLinks,
		type RichTextContent,
		type RichTextInline,
		type RichTextMark,
		type ShownImage
	} from '../core/rich-text.js';

	import { describeSizes, shareRow } from './image-sizes.js';

	interface Props {
		/** What a component gets for a `richText` field. */
		value: RichTextContent;
		/**
		 * How wide the text gets, in pixels, for the browser to choose files for the images. Without it,
		 * they can be as wide as the window.
		 */
		width?: number;
	}

	/** Plain HTML, of which only rows of images have styles. Put it in the UI kit's `Prose`, or style it yourself. */
	let { value, width }: Props = $props();

	type Block = RichTextContent['content'][number];
	type Item = Extract<Block, { type: 'bulletList' }>['content'][number];

	/** The text of an item goes right into it, not in a paragraph, as those have space around them. */
	function splitItem({ content }: Item): {
		text: RichTextInline[];
		rest: Block[];
	} {
		const [first, ...rest] = content;
		return first?.type === 'paragraph'
			? { text: first.content, rest }
			: { text: [], rest: content };
	}

	const has = (marks: RichTextMark[], type: RichTextMark['type']) =>
		marks.some((mark) => mark.type === type);
</script>

<!-- Spaces between these tags would show up in the text. Those right inside a tag don't. -->
{#snippet plain(node: RichTextInline)}{#if node.type === 'hardBreak'}<br
		/>{:else if has(node.marks, 'bold') && has(node.marks, 'italic')}<strong>
			<em>{node.text}</em>
		</strong>{:else if has(node.marks, 'bold')}<strong>
			{node.text}
		</strong>{:else if has(node.marks, 'italic')}<em>
			{node.text}
		</em>{:else}{node.text}{/if}{/snippet}

{#snippet inline(
	content: RichTextInline[]
)}{#each groupLinks(content) as { href, nodes }, index (index)}{#if href}<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the app owns the route --><a
				{href}
			>
				{#each nodes as node, index (index)}{@render plain(node)}{/each}
			</a>{:else}{#each nodes as node, index (index)}{@render plain(
					node
				)}{/each}{/if}{/each}{/snippet}

{#snippet figure({ caption, ...image }: ShownImage, sizes: string)}
	<figure style:--ratio={image.width / image.height}>
		<img {...image} {sizes} loading="lazy" />
		{#if caption}<figcaption>{caption}</figcaption>{/if}
	</figure>
{/snippet}

{#snippet items(content: Item[])}
	{#each content as item, index (index)}
		{const { text, rest } = $derived(splitItem(item))}
		<li>{@render inline(text)}{@render blocks(rest)}</li>
	{/each}
{/snippet}

{#snippet blocks(content: Block[])}
	{#each content as block, index (index)}
		{#if block.type === 'paragraph'}
			<p>{@render inline(block.content)}</p>
		{:else if block.type === 'heading' && block.attrs.level === 2}
			<h2>{@render inline(block.content)}</h2>
		{:else if block.type === 'heading'}
			<h3>{@render inline(block.content)}</h3>
		{:else if block.type === 'bulletList'}
			<ul>{@render items(block.content)}</ul>
		{:else if block.type === 'orderedList'}
			<ol start={block.attrs.start === 1 ? undefined : block.attrs.start}>
				{@render items(block.content)}
			</ol>
		{:else if block.type === 'blockquote'}
			<blockquote>{@render blocks(block.content)}</blockquote>
		{:else if block.type === 'image'}
			{@render figure(block.attrs, describeSizes({ width }))}
		{:else if block.type === 'imageRow'}
			{const shares = $derived(shareRow(block.content.map(({ attrs }) => attrs)))}
			<div class="row">
				{#each block.content as { attrs }, index (index)}
					{@render figure(attrs, describeSizes({ width, share: shares[index] }))}
				{/each}
			</div>
		{/if}
	{/each}
{/snippet}

{@render blocks(value.content)}

<style>
	/* Below each other on small screens. */
	.row {
		display: flex;
		flex-direction: column;
		gap: 1.25em;
		margin-bottom: 1.25em;
	}
	.row:last-child {
		margin-bottom: 0;
	}
	.row figure {
		margin: 0;
	}
	.row img {
		width: 100%;
		height: auto;
	}

	@media (min-width: 40rem) {
		.row {
			flex-direction: row;
			gap: 1em;
		}
		/* Wide images get more of the width, which makes all of them equally high. */
		.row figure {
			flex: var(--ratio) 1 0;
			min-width: 0;
		}
	}
</style>
