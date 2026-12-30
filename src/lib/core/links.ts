import * as v from 'valibot';
import { isSafeLink } from './guards.js';

/** A page or an item that a link leads to, wherever it moves. */
export interface LinkTarget {
	kind: 'page' | 'item';
	id: string;
}

/** The current paths of what links lead to, by how the link is saved. Has only what is live. */
export type LinkPaths = ReadonlyMap<string, string>;

/** What the editor shows about the page or item that a link leads to. */
export interface LinkTargetSummary {
	/** Null for an item while its collection has no page. */
	path: string | null;
	title: string;
	/** Whether visitors can open it. */
	isLive: boolean;
	/** The collection of an item. */
	collection?: string;
}

/** Ids as Postgres writes them, so that they can also be looked up by their text. */
const TARGET = /^(page|item):([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/;

/** How a link to a page or item is saved, like `page:0b9f6f0e-…`. Typed links are saved as they are. */
export const toLink = ({ kind, id }: LinkTarget): string => `${kind}:${id}`;

/** The page or item that a saved link leads to. Undefined if the link was typed. */
export function readLinkTarget(link: string): LinkTarget | undefined {
	const [, kind, id] = TARGET.exec(link) ?? [];
	return (kind === 'page' || kind === 'item') && id ? { kind, id } : undefined;
}

/** Whether a link can be saved: one to a page or item, or a typed one that is safe. */
export const isLink = (link: string): boolean => !!readLinkTarget(link) || isSafeLink(link);

/** Where a link leads now. Empty if that isn't live or was deleted, or if the link isn't allowed. */
export function showLink(link: string, paths: LinkPaths | undefined): string {
	if (readLinkTarget(link)) return paths?.get(link) ?? '';
	return isSafeLink(link) ? link : '';
}

/** A link to a page or item, as it is saved. */
export const targetLinkSchema = v.pipe(
	v.string(),
	v.check((link) => readLinkTarget(link) !== undefined)
);
