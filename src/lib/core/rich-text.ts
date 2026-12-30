import * as v from 'valibot';
import { isRecord } from './guards.js';
import { isLink, showLink, type LinkPaths } from './links.js';
import { mediaIdSchema, type CmsFile, type CmsImage } from './media.js';

/*
 * Rich text is saved as the JSON of the Tiptap editor, but only with what is listed here. This file
 * must not import Tiptap: it also runs on the pages of visitors.
 */

export type RichTextMark =
	{ type: 'bold' } | { type: 'italic' } | { type: 'link'; attrs: { href: string } };

export interface RichTextText {
	type: 'text';
	text: string;
	marks: RichTextMark[];
}

export type RichTextInline = RichTextText | { type: 'hardBreak' };

export interface RichTextListItem<Image> {
	type: 'listItem';
	content: RichTextBlock<Image>[];
}

export interface RichTextImage<Image> {
	type: 'image';
	attrs: Image;
}

/** `Image` is what is known about an image: its id where it is saved, its attributes on a page. */
export type RichTextBlock<Image> =
	| { type: 'paragraph'; content: RichTextInline[] }
	| { type: 'heading'; attrs: { level: 2 | 3 }; content: RichTextInline[] }
	| { type: 'bulletList'; content: RichTextListItem<Image>[] }
	| { type: 'orderedList'; attrs: { start: number }; content: RichTextListItem<Image>[] }
	| { type: 'blockquote'; content: RichTextBlock<Image>[] }
	| { type: 'imageRow'; content: RichTextImage<Image>[] }
	| RichTextImage<Image>;

export interface RichTextDocument<Image> {
	type: 'doc';
	/** Empty if there is no text. */
	content: RichTextBlock<Image>[];
}

export interface StoredImage {
	id: string;
	/** Empty if there is none. */
	caption: string;
}

export type ShownImage = CmsImage & { caption: string };

export type StoredRichText = RichTextDocument<StoredImage>;
/** Rich text as components get it, for `RichText`. */
export type RichTextContent = RichTextDocument<ShownImage>;

/** The most images next to each other. */
export const MAX_ROW_IMAGES = 3;

/**
 * Divides images into rows of at most `MAX_ROW_IMAGES`. The last one can be alone, and isn't a row
 * then.
 */
export function splitRow<T>(images: T[]): T[][] {
	const rows: T[][] = [];
	for (let start = 0; start < images.length; start += MAX_ROW_IMAGES) {
		rows.push(images.slice(start, start + MAX_ROW_IMAGES));
	}
	return rows;
}

function toRows<Image>(images: RichTextImage<Image>[]): RichTextBlock<Image>[] {
	return splitRow(images).flatMap((row): RichTextBlock<Image>[] =>
		row.length > 1 ? [{ type: 'imageRow', content: row }] : row
	);
}

interface Options {
	/** Whether it can have images. */
	images: boolean;
}

/** Leaves out everything that isn't allowed, but keeps the text of links. */
export function readRichText(value: unknown, options: Options): StoredRichText {
	return parse(value, options).document;
}

/** Whether `readRichText` would keep all of it. */
export function isRichText(value: unknown, options: Options): boolean {
	return parse(value, options).complete;
}

/** Whether there is anything to see. */
export function hasContent(document: StoredRichText): boolean {
	return findImageIds(document).length > 0 || firstLine(document) !== undefined;
}

/** The first paragraph or heading with text in it. */
export function firstLine({ content }: StoredRichText): string | undefined {
	for (const block of walk(content)) {
		if (block.type !== 'paragraph' && block.type !== 'heading') continue;
		const line = block.content.map((node) => (node.type === 'text' ? node.text : ' ')).join('');
		if (line.trim()) return line;
	}
}

export function findImageIds({ content }: StoredRichText): string[] {
	return [...walk(content)].flatMap((block) => (block.type === 'image' ? [block.attrs.id] : []));
}

/** Where the links in the text lead, as they are saved. */
export function findLinks({ content }: StoredRichText): string[] {
	return [...walk(content)].flatMap((block) =>
		block.type === 'paragraph' || block.type === 'heading'
			? block.content.flatMap((node) =>
					node.type === 'text'
						? node.marks.flatMap((mark) => (mark.type === 'link' ? [mark.attrs.href] : []))
						: []
				)
			: []
	);
}

/**
 * Replaces the ids of images by their attributes, and links to pages and items by their paths.
 * Images that were deleted are left out. Of links that lead nowhere, only the text stays.
 */
export function showRichText(
	{ content }: StoredRichText,
	files: ReadonlyMap<string, CmsFile>,
	links?: LinkPaths
): RichTextContent {
	const showMark = (mark: RichTextMark): RichTextMark[] => {
		if (mark.type !== 'link') return [mark];
		const href = showLink(mark.attrs.href, links);
		return href ? [{ type: 'link', attrs: { href } }] : [];
	};
	const showInline = (node: RichTextInline): RichTextInline =>
		node.type === 'text' ? { ...node, marks: node.marks.flatMap(showMark) } : node;

	const showImage = ({
		attrs: { id, caption }
	}: RichTextImage<StoredImage>): RichTextImage<ShownImage>[] => {
		const image = files.get(id)?.image;
		return image ? [{ type: 'image', attrs: { ...image, caption } }] : [];
	};

	const show = (blocks: RichTextBlock<StoredImage>[]): RichTextContent['content'] =>
		blocks.flatMap((block): RichTextContent['content'] => {
			switch (block.type) {
				case 'paragraph':
				case 'heading':
					return [{ ...block, content: block.content.map(showInline) }];
				case 'image':
					return showImage(block);
				case 'imageRow':
					return toRows(block.content.flatMap(showImage));
				case 'blockquote': {
					const quoted = show(block.content);
					return quoted.length ? [{ ...block, content: quoted }] : [];
				}
				case 'bulletList':
				case 'orderedList':
					return [
						{
							...block,
							content: block.content.map((item) => ({ ...item, content: show(item.content) }))
						}
					];
			}
		});

	return { type: 'doc', content: show(content) };
}

/**
 * Puts text with the same link together. A link that is partly bold is saved in pieces, but has to
 * be one link on the page.
 */
export function groupLinks(
	content: RichTextInline[]
): { href?: string; nodes: RichTextInline[] }[] {
	const groups: { href?: string; nodes: RichTextInline[] }[] = [];

	for (const node of content) {
		const link = node.type === 'text' && node.marks.find((mark) => mark.type === 'link');
		const href = link ? link.attrs.href : undefined;
		const last = groups.at(-1);
		if (last && last.href === href) last.nodes.push(node);
		else groups.push({ href, nodes: [node] });
	}
	return groups;
}

/** All blocks, including those in lists and quotes, from top to bottom. */
function* walk<Image>(blocks: RichTextBlock<Image>[]): Generator<RichTextBlock<Image>> {
	for (const block of blocks) {
		yield block;
		if (block.type === 'blockquote' || block.type === 'imageRow') yield* walk(block.content);
		if (block.type === 'bulletList' || block.type === 'orderedList') {
			for (const item of block.content) yield* walk(item.content);
		}
	}
}

/**
 * Builds a document that the editor can always open: it would start empty if it got a kind of node it
 * doesn't know, and needs a paragraph at the start of each list item.
 */
function parse(
	value: unknown,
	{ images }: Options
): { document: StoredRichText; complete: boolean } {
	let complete = true;

	function refuse(): [] {
		complete = false;
		return [];
	}

	/** Reads each node in a node's content. Without content, it is empty. */
	function each<T>(content: unknown, read: (node: Record<string, unknown>) => T[]): T[] {
		if (content === undefined) return [];
		if (!Array.isArray(content)) return refuse();
		return content.flatMap((node) => (isRecord(node) ? read(node) : refuse()));
	}

	function readMark({ type, attrs }: Record<string, unknown>): RichTextMark[] {
		if (type === 'bold' || type === 'italic') return [{ type }];
		if (type !== 'link' || !isRecord(attrs)) return refuse();
		const { href } = attrs;
		return typeof href === 'string' && isLink(href) ? [{ type, attrs: { href } }] : refuse();
	}

	function readInline({ type, text, marks }: Record<string, unknown>): RichTextInline[] {
		if (type === 'hardBreak') return [{ type }];
		if (type !== 'text' || typeof text !== 'string') return refuse();
		return text ? [{ type, text, marks: each(marks, readMark) }] : [];
	}

	function readItem({ type, content }: Record<string, unknown>): RichTextListItem<StoredImage>[] {
		if (type !== 'listItem') return refuse();
		const blocks = each(content, readBlock);
		if (blocks[0]?.type !== 'paragraph') blocks.unshift({ type: 'paragraph', content: [] });
		return [{ type, content: blocks }];
	}

	function readImage({ type, attrs }: Record<string, unknown>): RichTextImage<StoredImage>[] {
		if (type !== 'image' || !images || !isRecord(attrs)) return refuse();
		const { id, caption } = attrs;
		if (!v.is(mediaIdSchema.entries.id, id)) return refuse();
		return [{ type, attrs: { id, caption: typeof caption === 'string' ? caption : '' } }];
	}

	function readBlock(node: Record<string, unknown>): RichTextBlock<StoredImage>[] {
		const { type, content } = node;
		const attrs = isRecord(node.attrs) ? node.attrs : {};

		switch (type) {
			case 'paragraph':
				return [{ type, content: each(content, readInline) }];
			case 'heading':
				if (attrs.level !== 2 && attrs.level !== 3) refuse();
				return [
					{
						type,
						attrs: { level: attrs.level === 3 ? 3 : 2 },
						content: each(content, readInline)
					}
				];
			case 'bulletList': {
				const items = each(content, readItem);
				return items.length ? [{ type, content: items }] : [];
			}
			case 'orderedList': {
				const items = each(content, readItem);
				const start = Number.isSafeInteger(attrs.start) ? (attrs.start as number) : 1;
				return items.length ? [{ type, attrs: { start }, content: items }] : [];
			}
			case 'blockquote': {
				const blocks = each(content, readBlock);
				return blocks.length ? [{ type, content: blocks }] : [];
			}
			case 'image':
				return readImage(node);
			case 'imageRow':
				return toRows(each(content, readImage));
			default:
				return refuse();
		}
	}

	const isDocument = isRecord(value) && value.type === 'doc';
	const content = isDocument ? each(value.content, readBlock) : refuse();

	// The editor always adds a paragraph after an image or list, to type in.
	const isEmpty = (block: RichTextBlock<StoredImage> | undefined) =>
		block?.type === 'paragraph' && !block.content.length;
	while (isEmpty(content.at(-1))) content.pop();

	return { document: { type: 'doc', content }, complete };
}
