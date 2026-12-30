import type { PageContent } from './content.js';

/** The path to open to see a draft, or why there is none. */
export type PreviewTarget = { path: string } | { problem: string };

/** What is at a path once every draft on the site is published, and where to edit it. */
export interface PagePreview {
	content: PageContent;
	/** The id of the page. */
	page: string;
	/** The item that it shows, if it is the page of a collection. */
	item?: { id: string; collection: string };
}
