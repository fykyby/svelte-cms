import { and, desc, eq, not, sql } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import type { CmsConfig } from '../../core/config.js';
import { ContentError } from '../../core/content.js';
import type { Paginated } from '../../core/pagination.js';
import type { UploadListQuery, UploadSummary } from '../../core/uploads.js';
import { describeUsage } from '../../core/usage.js';
import type { Database } from '../db/index.js';
import { media, user } from '../db/schema.js';
import { paginate } from '../pagination.js';
import { contains } from '../search.js';
import { sortBy } from '../sorting.js';
import type { MediaService } from './media.js';
import { findHolders, isMentioned, type IsVisible } from './usage.js';

export type UploadService = ReturnType<typeof createUploadService>;

/** What visitors uploaded, for the admin panel. The app's code uses `services/app-files.ts`. */
export function createUploadService(
	db: Database,
	config: CmsConfig,
	files: Pick<MediaService, 'getFiles' | 'findUsage' | 'deleteUploads'>
) {
	return {
		/** Whether there are any. */
		async exist(): Promise<boolean> {
			const found = await db
				.select({ id: media.id })
				.from(media)
				.where(eq(media.upload, true))
				.limit(1);
			return found.length > 0;
		},

		/** By default the newest first. Searches their names and those of their owners. */
		list(
			{ search, page, sort, usage }: UploadListQuery,
			isVisible: IsVisible
		): Promise<Paginated<UploadSummary>> {
			const isUsed = isMentioned(media.id);
			const filter = and(
				eq(media.upload, true),
				contains(search, media.name, user.name, user.email),
				usage && (usage === 'used' ? isUsed : not(isUsed))
			);
			const counting = db
				.select({ total: sql<number>`count(*)::int` })
				.from(media)
				.leftJoin(user, eq(user.id, media.owner))
				.where(filter)
				.then(([row]) => row?.total ?? 0);

			return paginate(page, counting, async ({ limit, offset }) => {
				const rows = await db
					.select({
						id: media.id,
						access: media.access,
						createdAt: media.createdAt,
						owner: { name: user.name, email: user.email }
					})
					.from(media)
					.leftJoin(user, eq(user.id, media.owner))
					.where(filter)
					.orderBy(
						...sortBy(sort, {
							name: sql`lower(${media.name})`,
							size: media.size,
							owner: sql`lower(${user.name})`,
							created: media.createdAt
						}),
						desc(media.createdAt),
						// The id keeps files with equal values from moving between pages.
						desc(media.id)
					)
					.limit(limit)
					.offset(offset);
				const ids = rows.map(({ id }) => id);
				const [found, holders] = await Promise.all([
					files.getFiles(ids),
					findHolders(db, config, ids, isVisible)
				]);
				return rows.flatMap(({ id, access, createdAt, owner }) => {
					const file = found.get(id);
					// It can be deleted in the meantime.
					if (!file) return [];
					const { name, url, size } = file;
					const items = holders.get(id) ?? [];
					return [{ id, name, url, size, isPublic: access === 'public', createdAt, owner, items }];
				});
			});
		},

		/**
		 * Removes a file for good. Not while something has it: that would change what someone sent, also
		 * where nobody can edit it.
		 */
		async delete(id: string, isVisible?: IsVisible): Promise<void> {
			await files.deleteUploads([id], { unused: true });
			const isLeft = await db.$count(media, and(eq(media.id, id), eq(media.upload, true)));
			if (!isLeft) return;
			const places = describeUsage(await files.findUsage([id], isVisible));
			throw new ContentError(m.it_belongs_to_delete_that_instead({ places }));
		}
	};
}
