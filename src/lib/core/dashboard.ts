import type { PageStatus } from './page-settings.js';
import {
	collectionPath,
	editorPath,
	itemEditorPath,
	layoutEditorPath,
	LAYOUTS_PATH,
	pageListPath,
	SHARED_BLOCKS_PATH,
	sharedBlockPath
} from './paths.js';
import type { DraftTarget } from './presence.js';

/** What visitors don't see yet: drafts that were never published, and changes to what is live. */
export type UnpublishedStatus = Exclude<PageStatus, 'published'>;

/** Content that is listed together in the admin panel. */
export interface ContentGroup {
	kind: DraftTarget['kind'];
	/** The name of the collection, for items. */
	collection?: string;
}

export interface ContentCount extends ContentGroup, Record<UnpublishedStatus, number> {
	label: string;
	total: number;
	/** Whether nothing in it is ever published. */
	isPrivate: boolean;
}

export interface ChangedContent extends ContentGroup {
	/** The name of a layout, or the id of anything else. */
	id: string;
	title: string;
	/** What it is, such as `Page` or the name of its collection. */
	label: string;
	status: PageStatus;
	updatedAt: Date;
	/** Who last changed its draft. Null if nobody knows, such as when a script did. */
	savedBy: string | null;
}

export interface ContentOverview {
	/** Every kind of content, in the order of the sidebar. */
	counts: ContentCount[];
	/** How many files the media library has. */
	files: number;
	/** What was last changed or published. */
	latest: ChangedContent[];
}

/** The list with this content, or all of it without a status. Lists without a filter for the status are sorted by it instead. */
export function contentListPath(
	{ kind, collection }: ContentGroup,
	status?: UnpublishedStatus
): string {
	if (kind === 'page') return pageListPath({ search: '', page: 1, status });
	if (kind === 'item') return collectionPath(collection ?? '', { status });
	return kind === 'layout' ? LAYOUTS_PATH : SHARED_BLOCKS_PATH + (status ? '?sort=status' : '');
}

/** Where a draft is edited. */
export function draftEditorPath({
	kind,
	collection,
	id
}: Pick<ChangedContent, 'kind' | 'collection' | 'id'>): string {
	if (kind === 'page') return editorPath(id, { search: '', page: 1 });
	if (kind === 'item') return itemEditorPath(collection ?? '', id);
	return kind === 'layout' ? layoutEditorPath(id) : sharedBlockPath(id);
}
