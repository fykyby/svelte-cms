import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { getItemNoun, getLabel } from '../../core/labels.js';
import type { CmsConfig } from '../../core/config.js';
import {
	ContentError,
	requireCollection,
	validateItem,
	type StoredItem
} from '../../core/content.js';
import { findMediaIds } from '../../core/fields.js';
import {
	findReferences,
	findRelations,
	getRelationLabel,
	type FoundRelation
} from '../../core/relations.js';
import type { Database } from '../db/index.js';
import { items } from '../db/schema.js';
import { pointsTo } from './item-filters.js';
import { checkFiles } from './usable-files.js';
import { describeItem } from './usage.js';

type Reader = Pick<Database, 'select'>;

export const pointsToItself = ({ path, field }: FoundRelation) =>
	new ContentError(
		m.a_cant_point_to_itself({
			relationLabel: getRelationLabel(path, field),
			itemNoun: getItemNoun(field.collection)
		})
	);

/**
 * Refuses to let two items point to the same one with a `unique` relation. The items that they
 * point to are locked, so that nobody else can do so at the same time.
 */
export async function checkUnique(
	tx: Reader,
	config: CmsConfig,
	{ collection, ids, except }: { collection: string; ids: string[]; except: string[] },
	{ path, field }: FoundRelation,
	version: 'draft' | 'published'
): Promise<void> {
	if (!field.unique || !ids.length) return;
	await tx
		.select({ id: items.id })
		.from(items)
		.where(inArray(items.id, ids))
		.orderBy(items.id)
		.for('update');

	const [other] = await tx
		.select({ collection: items.collection, slug: items.slug, draft: items.draft })
		.from(items)
		.where(
			and(
				eq(items.collection, collection),
				except.length ? sql`${items.id} not in ${except}` : undefined,
				version === 'published' ? isNotNull(items.published) : undefined,
				pointsTo(path, field, ids, items[version])
			)
		)
		.limit(1);
	if (!other) return;

	const label = getRelationLabel(path, field);
	const say = version === 'published' ? m.unique_taken_live : m.unique_taken;
	throw new ContentError(
		say({ label, item: describeItem(config, other), itemNoun: getItemNoun(field.collection) })
	);
}

/** Checks what an item points to, before that is saved. */
export async function checkRelations(
	tx: Reader,
	config: CmsConfig,
	{ id, collection, data }: { id: string; collection: string; data: Record<string, unknown> },
	version: 'draft' | 'published'
): Promise<void> {
	const { fields } = requireCollection(config, collection);
	const references = findReferences(fields, data);
	for (const relation of findRelations(fields)) {
		const ids = references
			.filter(({ path }) => path === relation.path)
			.map((reference) => reference.id);
		if (ids.includes(id)) throw pointsToItself(relation);
		await checkUnique(tx, config, { collection, ids, except: [id] }, relation, version);
	}
}

interface PublishedValues {
	draft: StoredItem;
	published: StoredItem;
	publishedAt: Date;
	publishedChangedAt: Date;
}

/** What to save for an item. Throws a `ContentError` if anything in it is wrong. */
export async function checkItem(
	tx: Reader,
	config: CmsConfig,
	{ id, collection, content }: { id: string; collection: string; content: StoredItem },
	version: 'draft' | 'published'
): Promise<StoredItem> {
	const checked = validateItem(config, collection, content);
	await checkRelations(tx, config, { id, collection, data: checked.data }, version);
	return checked;
}

/** What to save to make the draft of an item live. Throws a `ContentError` if anything in it is wrong. */
export async function preparePublished(
	tx: Reader,
	config: CmsConfig,
	item: { id: string; collection: string; draft: StoredItem; publishedAt: Date | null }
): Promise<PublishedValues> {
	const { id, collection, publishedAt } = item;
	const definition = requireCollection(config, collection);
	const { fields } = definition;
	if (definition.private) {
		throw new ContentError(
			m.are_private_so_they_cant_be_published({ label: getLabel(definition) })
		);
	}
	const draft = await checkItem(tx, config, { id, collection, content: item.draft }, 'published');
	await checkFiles(tx, findMediaIds(fields, draft.data));
	// Lists show the newest first, and correcting an old item doesn't make it new.
	const now = new Date();
	return {
		draft,
		published: draft,
		publishedAt: publishedAt ?? now,
		publishedChangedAt: now
	};
}
