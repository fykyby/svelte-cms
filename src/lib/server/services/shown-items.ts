import { findCollection, type CmsConfig } from '../../core/config.js';
import type { CollectionDefinition } from '../../core/definitions.js';
import {
	findMediaIds,
	findTargetLinks,
	type FindInFields,
	type MediaFiles
} from '../../core/fields.js';
import { showItem, type LiveItem } from '../../core/items.js';
import { findReferences } from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { getLinkPaths } from './links.js';
import { loadRelated } from './live-items.js';
import type { MediaService } from './media.js';
import type { ContentVersion } from './version.js';

/**
 * Loads what items of a collection point to, such as files and other items. Returns a function that
 * shows one of them, with all of its fields, as components get it.
 */
export async function createItemReader(
	db: Database,
	config: CmsConfig,
	media: Pick<MediaService, 'getFiles'>,
	{ fields, private: isPrivate }: CollectionDefinition,
	items: LiveItem[],
	version: ContentVersion
): Promise<(item: LiveItem) => Record<string, unknown>> {
	const related = await loadRelated(
		db,
		config,
		items.flatMap(({ data }) => findReferences(fields, data)),
		version
	);
	const shown = [
		...items.map(({ data }) => ({ fields, data })),
		...[...related.values()].map(({ collection, data }) => ({
			fields: findCollection(config, collection)?.fields ?? {},
			data
		}))
	];
	const findAll = (find: FindInFields) => [
		...new Set(shown.flatMap(({ fields, data }) => find(fields, data)))
	];
	const [files, links]: [MediaFiles, Awaited<ReturnType<typeof getLinkPaths>>] = await Promise.all([
		media.getFiles(findAll(findMediaIds), { includePrivate: isPrivate }),
		getLinkPaths(db, config, findAll(findTargetLinks), version)
	]);
	return (item) => showItem(fields, item, files, { related, links });
}
