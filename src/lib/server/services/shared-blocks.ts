import { asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { findBlock, type CmsConfig } from '../../core/config.js';
import {
	ContentError,
	readDraftShared,
	validateShared,
	type SharedContent
} from '../../core/content.js';
import { findMediaIds } from '../../core/fields.js';
import { isSame } from '../../core/merge.js';
import type { PageStatus } from '../../core/page-settings.js';
import type { ListQuery, Paginated } from '../../core/pagination.js';
import type { DraftResult } from '../../core/revisions.js';
import type {
	SharedBlockDraft,
	SharedBlockInfo,
	SharedBlockSummary
} from '../../core/shared-blocks.js';
import type { Database } from '../db/index.js';
import { pages, sharedBlocks } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy, statusRank } from '../sorting.js';
import { isUniqueViolation, NameError, notLive } from './errors.js';
import { findPreviewWith } from './preview-targets.js';
import { checkFiles } from './usable-files.js';
import type { ContentVersion } from './version.js';

export type SharedBlockService = ReturnType<typeof createSharedBlockService>;

type Reader = Pick<Database, 'select'>;

type SharedChanges = Omit<Partial<typeof sharedBlocks.$inferInsert>, 'revision'> & {
	revision?: SQL;
};

/** For everything that changes the content of a draft. `by` is the id of the user. */
const revise = (by?: string) => ({
	revision: sql`${sharedBlocks.revision} + 1`,
	revisedBy: by ?? null
});

/** How many pages an error names. */
const MAX_NAMED_PAGES = 5;

export const sharedBlockStatus = sql<PageStatus>`case
	when ${sharedBlocks.published} is null then 'draft'
	when ${sharedBlocks.published} = ${sharedBlocks.draft} then 'published'
	else 'changed'
end`;

const info = {
	id: sharedBlocks.id,
	name: sharedBlocks.name,
	type: sql<string>`${sharedBlocks.draft} ->> 'type'`,
	status: sharedBlockStatus
};

/** What the content of a page contains if it has the shared block. */
const reference = (id: unknown) =>
	sql`jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object('shared', ${id}::text)))`;

// Drizzle leaves out the table of a column when it selects from a single one. Inside these
// subqueries, `id` would then be the page's.
const own = reference(sql`${sharedBlocks}.id`);

/** Whether the draft of a page has a block of this type, of its own or a shared one. */
export const hasBlock = (type: string): SQL =>
	sql`(${pages}.draft @> ${JSON.stringify({ blocks: [{ type }] })}::jsonb or exists (
		select 1 from ${sharedBlocks}
		where ${sharedBlocks}.draft ->> 'type' = ${type} and ${pages}.draft @> ${own}
	))`;

const summary = {
	...info,
	pages: sql<number>`(select count(*)::int from ${pages}
		where ${pages}.draft @> ${own} or ${pages}.published @> ${own})`,
	livePages: sql<number>`(select count(*)::int from ${pages} where ${pages}.published @> ${own})`
};

export function createSharedBlockService(db: Database, config: CmsConfig) {
	/** What the admin calls the block. The database only knows its name. */
	const typeLabel = sql`lower(coalesce(${JSON.stringify(
		Object.fromEntries(config.blocks.map(({ definition }) => [definition.name, definition.label]))
	)}::jsonb ->> (${info.type}), ${info.type}))`;

	return {
		/** The shared blocks by their name, which is also what a search looks for. */
		list({ search, page, sort }: ListQuery): Promise<Paginated<SharedBlockSummary>> {
			const filter = contains(search, sharedBlocks.name);
			return paginate(page, db.$count(sharedBlocks, filter), ({ limit, offset }) =>
				db
					.select(summary)
					.from(sharedBlocks)
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							name: sharedBlocks.name,
							type: typeLabel,
							pages: summary.pages,
							status: statusRank(info.status)
						}),
						asc(sharedBlocks.name)
					)
					.limit(limit)
					.offset(offset)
			);
		},

		/** A shared block's draft, to edit it. */
		async getDraft(id: string): Promise<SharedBlockDraft | undefined> {
			const [row] = await db
				.select({ ...summary, draft: sharedBlocks.draft, revision: sharedBlocks.revision })
				.from(sharedBlocks)
				.where(eq(sharedBlocks.id, id));
			if (!row) return;

			const { draft, ...block } = row;
			const preview = await findPreviewWith(
				db,
				config,
				sql`${pages.draft} @> ${reference(id)}`,
				'No page has this block yet'
			);
			return { ...block, data: draft.data, preview };
		},

		/** What visitors see, or the draft if it was never published. For a copy on a page. */
		async getContent(id: string): Promise<SharedContent | undefined> {
			const [row] = await db
				.select({ draft: sharedBlocks.draft, published: sharedBlocks.published })
				.from(sharedBlocks)
				.where(eq(sharedBlocks.id, id));
			return row?.published ?? row?.draft;
		},

		/** Adds a draft. Its type can't change later. */
		async create(input: {
			name: string;
			type: string;
			data: Record<string, unknown>;
		}): Promise<SharedBlockInfo> {
			const { name, type } = input;
			const [block] = await db
				.insert(sharedBlocks)
				.values({ name, draft: readDraftShared(config, type, input.data) })
				.onConflictDoNothing({ target: sharedBlocks.name })
				.returning({ id: sharedBlocks.id });

			if (!block) throw nameTaken(name);
			return { id: block.id, name, type, status: 'draft' };
		},

		/** Adds a draft with the content of another one's draft, mistakes included. */
		async duplicate(id: string, name: string): Promise<string> {
			const [source] = await db
				.select({ draft: sharedBlocks.draft })
				.from(sharedBlocks)
				.where(eq(sharedBlocks.id, id));
			if (!source) throw gone();

			const [block] = await db
				.insert(sharedBlocks)
				.values({ name, draft: source.draft })
				.onConflictDoNothing({ target: sharedBlocks.name })
				.returning({ id: sharedBlocks.id });

			if (!block) throw nameTaken(name);
			return block.id;
		},

		async rename(id: string, name: string): Promise<void> {
			try {
				const renamed = await db
					.update(sharedBlocks)
					.set({ name })
					.where(eq(sharedBlocks.id, id))
					.returning({ id: sharedBlocks.id });
				if (!renamed.length) throw gone();
			} catch (error) {
				if (isUniqueViolation(error)) throw nameTaken(name);
				throw error;
			}
		},

		/**
		 * Replaces the draft, mistakes included. The live site doesn't change. With a `revision`, only
		 * if no other was saved since.
		 */
		async saveDraft(
			id: string,
			data: Record<string, unknown>,
			revision?: number,
			by?: string
		): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, ({ draft }) => ({
				draft: readDraftShared(config, draft.type, data),
				...revise(by)
			}));
		},

		/**
		 * Makes the draft live on every page that has the block, if nothing in it is wrong. With a
		 * `revision`, only if no other was saved since.
		 */
		async publish(id: string, revision?: number): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, async ({ name, draft: saved }, tx) => {
				const draft = validateShared(config, name, saved);
				await checkFiles(tx, findFiles(config, draft));
				return { draft, published: draft, publishedAt: new Date() };
			});
		},

		/**
		 * Makes the draft the same as what is live again. With a `revision`, only if no other was saved
		 * since.
		 */
		async discardDraft(
			id: string,
			revision?: number,
			by?: string
		): Promise<DraftResult<Record<string, unknown>>> {
			return change(id, revision, ({ draft, published }) => {
				if (!published) throw notLive();
				return { draft: published, ...(isSame(draft, published) ? {} : revise(by)) };
			});
		},

		/** Removes a shared block that no page has. */
		async delete(id: string): Promise<void> {
			await db.transaction(async (tx) => {
				// Waits for pages that are being saved with it, and makes later ones wait.
				await tx
					.select({ id: sharedBlocks.id })
					.from(sharedBlocks)
					.where(eq(sharedBlocks.id, id))
					.for('update');

				const used = await tx
					.select({ path: pages.path })
					.from(pages)
					.where(sql`${pages.draft} @> ${reference(id)} or ${pages.published} @> ${reference(id)}`)
					.orderBy(asc(pages.path));
				if (used.length) throw new ContentError(describeUse(used.map(({ path }) => path)));

				await tx.delete(sharedBlocks).where(eq(sharedBlocks.id, id));
			});
		}
	};

	async function change(
		id: string,
		revision: number | undefined,
		update: (
			block: Pick<typeof sharedBlocks.$inferSelect, 'name' | 'draft' | 'published'>,
			tx: Reader
		) => SharedChanges | Promise<SharedChanges>
	): Promise<DraftResult<Record<string, unknown>>> {
		return db.transaction(async (tx) => {
			const [block] = await tx
				.select({
					name: sharedBlocks.name,
					draft: sharedBlocks.draft,
					published: sharedBlocks.published,
					revision: sharedBlocks.revision
				})
				.from(sharedBlocks)
				.where(eq(sharedBlocks.id, id))
				.for('update');
			if (!block) throw gone();
			if (revision !== undefined && revision !== block.revision) {
				return { newer: { revision: block.revision, content: block.draft.data } };
			}

			const [changed] = await tx
				.update(sharedBlocks)
				.set(await update(block, tx))
				.where(eq(sharedBlocks.id, id))
				.returning({ revision: sharedBlocks.revision });
			if (!changed) throw gone();
			return changed;
		});
	}
}

/** What the page editor shows for these shared blocks. */
export async function getSharedInfo(db: Reader, ids: string[]): Promise<SharedBlockInfo[]> {
	if (!ids.length) return [];
	return db.select(info).from(sharedBlocks).where(inArray(sharedBlocks.id, ids));
}

/** The content of these shared blocks. Those that don't have the `version` are missing. */
export async function getSharedContents(
	db: Reader,
	ids: string[],
	version: ContentVersion
): Promise<Map<string, SharedContent>> {
	if (!ids.length) return new Map();
	const rows = await db
		.select({ id: sharedBlocks.id, content: sharedBlocks[version] })
		.from(sharedBlocks)
		.where(inArray(sharedBlocks.id, ids));

	return new Map(rows.flatMap(({ id, content }) => (content ? [[id, content]] : [])));
}

/**
 * Checks that these exist, and keeps them from being deleted until the transaction ends. Returns the
 * names of their blocks by their id.
 */
export async function holdShared(tx: Reader, ids: string[]): Promise<Map<string, string>> {
	if (!ids.length) return new Map();
	const found = await tx
		.select({ id: sharedBlocks.id, type: info.type })
		.from(sharedBlocks)
		.where(inArray(sharedBlocks.id, ids))
		// Always in the same order, so that two pages never wait for each other.
		.orderBy(asc(sharedBlocks.id))
		.for('share');

	if (found.length < ids.length) {
		throw new ContentError('A shared block on this page was deleted. Remove it from the page.');
	}
	return new Map(found.map(({ id, type }) => [id, type]));
}

/**
 * Publishes those that never were, together with the first page that has them. Nothing else on the
 * site changes by that. Drafts of the others stay drafts.
 */
export async function publishNewShared(
	tx: Pick<Database, 'select' | 'update'>,
	config: CmsConfig,
	ids: string[],
	isAllowed: boolean
): Promise<void> {
	if (!ids.length) return;
	const blocks = await tx
		.select({
			id: sharedBlocks.id,
			name: sharedBlocks.name,
			draft: sharedBlocks.draft,
			published: sharedBlocks.published
		})
		.from(sharedBlocks)
		.where(inArray(sharedBlocks.id, ids))
		.orderBy(asc(sharedBlocks.id))
		.for('update');

	for (const { id, name, draft: saved, published } of blocks) {
		// Pages can go live with blocks that are no longer in the config. Visitors don't see those.
		if (published || !findBlock(config, saved.type)) continue;
		if (!isAllowed) {
			throw new ContentError(
				`The shared block “${name}” was never published, and your role can't publish it`
			);
		}

		const draft = validateShared(config, name, saved);
		await checkFiles(tx, findFiles(config, draft));
		await tx
			.update(sharedBlocks)
			.set({ draft, published: draft, publishedAt: new Date() })
			.where(eq(sharedBlocks.id, id));
	}
}

const findFiles = (config: CmsConfig, { type, data }: SharedContent) =>
	findMediaIds(findBlock(config, type)?.definition.fields ?? {}, data);

function describeUse(paths: string[]): string {
	const named = paths.slice(0, MAX_NAMED_PAGES).join(', ');
	const more = paths.length - MAX_NAMED_PAGES;
	return `It is still used on ${named}${more > 0 ? ` and ${more} more` : ''}. Remove or detach it there, then save and publish those pages.`;
}

function nameTaken(name: string): NameError {
	return new NameError(`There is already a shared block named "${name}"`);
}

function gone(): ContentError {
	return new ContentError('This shared block no longer exists');
}
