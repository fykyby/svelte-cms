import * as v from 'valibot';
import { isSafeLink } from './guards.js';

/** A page or an item that a link leads to, wherever it moves. */
export interface LinkTarget {
	kind: 'page' | 'item';
	id: string;
	/** What goes after its path, like `?category=news` or `#team`. Can be wrong in a draft. */
	suffix?: string;
}

/** The current paths of what links lead to, by the link without its suffix. Has only what is live. */
export type LinkPaths = ReadonlyMap<string, string>;

/** What the editor shows about the page or item that a link leads to. */
export interface LinkTargetSummary {
	/** Null for an item while its collection has no page, or an item in its address isn't live. */
	path: string | null;
	title: string;
	/** Whether visitors can open it. */
	isLive: boolean;
	/** The collection of an item. */
	collection?: string;
}

/** Ids as Postgres writes them, so that they can also be looked up by their text. */
const TARGET = /^(page|item):([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})(.*)$/;
const SUFFIX = /^([?#]\S*)?$/;

/** How a link to a page or item is saved, like `page:0b9f6f0e-…#team`. Typed links are saved as they are. */
export const toLink = ({ kind, id, suffix = '' }: LinkTarget): string => `${kind}:${id}${suffix}`;

/** The page or item that a saved link leads to. Undefined if the link was typed. */
export function readLinkTarget(link: string): Required<LinkTarget> | undefined {
	const [, kind, id, suffix = ''] = TARGET.exec(link) ?? [];
	return (kind === 'page' || kind === 'item') && id ? { kind, id, suffix } : undefined;
}

/** Whether a link can be saved: one to a page or item, or a typed one that is safe. */
export function isLink(link: string): boolean {
	const target = readLinkTarget(link);
	return target ? SUFFIX.test(target.suffix) : isSafeLink(link);
}

/** Where a link leads now. Empty if that isn't live or was deleted, or if the link isn't allowed. */
export function showLink(link: string, paths: LinkPaths | undefined): string {
	if (!isLink(link)) return '';
	const target = readLinkTarget(link);
	if (!target) return link;
	const { kind, id, suffix } = target;
	const path = paths?.get(toLink({ kind, id }));
	return path ? path + suffix : '';
}

/** A link to a page or item, as it is saved but without a suffix. */
export const targetLinkSchema = v.pipe(
	v.string(),
	v.check((link) => readLinkTarget(link)?.suffix === '')
);
