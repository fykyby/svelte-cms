import { sql, type SQL } from 'drizzle-orm';
import { findBlock, findCollection, findLayout, type CmsConfig } from '../../core/config.js';
import {
	migrateBlock,
	type SharedContent,
	type StoredItem,
	type StoredLayout,
	type StoredPage
} from '../../core/content.js';
import { migrateContent } from '../../core/migrations.js';
import type { Database } from '../db/index.js';
import { items, layouts, pages, sharedBlocks } from '../db/schema.js';

/** How many rows are locked and changed at once. */
const BATCH_SIZE = 100;

/** One kind of content, with a draft and a live version in each row. */
interface ContentTable<Content> {
	table: typeof pages | typeof sharedBlocks | typeof layouts | typeof items;
	key: 'id' | 'name';
	/** What the log calls a row. */
	title: SQL;
	/** Whether a version of the content is older than its definition. Null if there is none. */
	isOutdated: (content: SQL) => SQL;
	/** Returns the same object if there is nothing to do. */
	migrate: (content: Content, row: { type: string; title: string }) => Content;
}

/** The newest versions by name, of definitions with migrations. */
type Versions = Record<string, number>;

/**
 * Runs the migrations of blocks, layouts and collections on everything that is saved with an older
 * version. It has to be in the database, as lists are filtered and sorted there. Several servers can do
 * this at the same time: each row is locked, and checked again once it is free.
 */
export async function migrateSavedContent(db: Database, config: CmsConfig): Promise<void> {
	const blocks = getVersions(config.blocks.map(({ definition }) => definition));
	const layoutVersions = getVersions(config.layouts.map(({ definition }) => definition));
	const collections = getVersions(config.collections ?? []);

	if (Object.keys(blocks).length) {
		// The settings of a shared block are saved on the page, which doesn't know its type.
		const shared = await db
			.select({ id: sharedBlocks.id, type: sql<string>`${sharedBlocks.draft} ->> 'type'` })
			.from(sharedBlocks);
		const types = new Map(shared.map(({ id, type }) => [id, type]));

		await migrateTable<StoredPage>(db, {
			table: pages,
			key: 'id',
			title: sql`'page ' || path`,
			isOutdated: (content) => sql`exists (
				select 1 from jsonb_array_elements(coalesce(${content} -> 'blocks', '[]')) as block
				left join ${sharedBlocks} as shared on shared.id::text = block ->> 'shared'
				where ${isOlder(sql`block`, sql`coalesce(block ->> 'type', shared.draft ->> 'type')`, blocks)}
			)`,
			migrate(page, { title }) {
				const migrated = page.blocks.map((block, index) =>
					attempt(`block ${index + 1} of the ${title}`, block, () =>
						migrateBlock(config, block, types)
					)
				);
				const isChanged = migrated.some((block, index) => block !== page.blocks[index]);
				return isChanged ? { ...page, blocks: migrated } : page;
			}
		});

		await migrateTable<SharedContent>(db, {
			table: sharedBlocks,
			key: 'id',
			title: sql`'shared block ' || name`,
			isOutdated: (content) => isOlder(content, sql`${content} ->> 'type'`, blocks),
			migrate(content, { title }) {
				const definition = findBlock(config, content.type)?.definition;
				return definition
					? attempt(title, content, () => migrateContent(definition, content))
					: content;
			}
		});
	}

	if (Object.keys(layoutVersions).length) {
		await migrateTable<StoredLayout>(db, {
			table: layouts,
			key: 'name',
			title: sql`'layout ' || name`,
			isOutdated: (content) => isOlder(content, sql`name`, layoutVersions),
			migrate(content, { type, title }) {
				const definition = findLayout(config, type)?.definition;
				return definition
					? attempt(title, content, () => migrateContent(definition, content))
					: content;
			}
		});
	}

	if (Object.keys(collections).length) {
		await migrateTable<StoredItem>(db, {
			table: items,
			key: 'id',
			title: sql`'item ' || collection || '/' || slug`,
			isOutdated: (content) => isOlder(content, sql`collection`, collections),
			migrate(content, { type, title }) {
				const definition = findCollection(config, type);
				return definition
					? attempt(title, content, () => migrateContent(definition, content))
					: content;
			}
		});
	}
}

const getVersions = (definitions: { name: string; version: number }[]): Versions =>
	Object.fromEntries(
		definitions.filter(({ version }) => version > 1).map(({ name, version }) => [name, version])
	);

/** Whether saved JSON has an older version than its definition, which has this name. */
const isOlder = (content: SQL, name: SQL, versions: Versions): SQL =>
	sql`coalesce((${content} ->> 'version')::int, 1) < (${JSON.stringify(versions)}::jsonb ->> (${name}))::int`;

/**
 * Keeps the content as it is if a migration fails, as old content must never take the site down. It
 * is shown like content without migrations, and the next start tries again.
 */
function attempt<T>(title: string, content: T, migrate: () => T): T {
	try {
		return migrate();
	} catch (error) {
		console.error(`The CMS couldn't migrate the ${title}. It stays as it was saved.`, error);
		return content;
	}
}

async function migrateTable<Content>(
	db: Database,
	{ table, key, title, isOutdated, migrate }: ContentTable<Content>
): Promise<void> {
	const id = sql.identifier(key);
	// Those that fail stay outdated, so this is asked only once. In this order, so that two servers
	// never wait for each other.
	const outdated = await db.execute<{ id: string }>(sql`
		select saved.${id}::text as id from ${table} as saved
		where ${isOutdated(sql`saved.draft`)}
			or (saved.published is not null and ${isOutdated(sql`saved.published`)})
		order by saved.${id}
	`);
	const ids = outdated.map(({ id }) => id);

	for (let start = 0; start < ids.length; start += BATCH_SIZE) {
		const batch = JSON.stringify(ids.slice(start, start + BATCH_SIZE));
		await db.transaction(async (tx) => {
			const type = table === items ? sql`collection` : id;
			const rows = await tx.execute<{
				id: string;
				type: string;
				title: string;
				draft: Content;
				published: Content | null;
			}>(sql`
				select ${id}::text as id, ${type}::text as type, ${title} as title, draft, published
				from ${table}
				where ${id}::text in (select jsonb_array_elements_text(${batch}::jsonb))
				order by ${table}.${id}
				for update
			`);

			for (const row of rows) {
				const draft = migrate(row.draft, row);
				const published = row.published && migrate(row.published, row);
				const draftChanged = draft !== row.draft;
				if (!draftChanged && published === row.published) continue;

				// Its dates stay, as nobody edited it. Editors who have the draft open get the new one,
				// instead of saving the old fields over it.
				await tx.execute(sql`
					update ${table} set
						draft = ${JSON.stringify(draft)}::jsonb,
						published = ${published && JSON.stringify(published)}::jsonb
						${draftChanged ? sql`, revision = revision + 1, revised_by = null` : sql``}
					where ${id}::text = ${row.id}
				`);
			}
		});
	}
}
