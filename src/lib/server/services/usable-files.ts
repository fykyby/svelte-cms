import { asc, inArray } from 'drizzle-orm';
import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import { isId } from '../../core/fields.js';
import type { Database } from '../db/index.js';
import { media } from '../db/schema.js';

/**
 * Refuses private files of the library in something that is about to go live, and keeps the others from
 * becoming private until the transaction ends. What visitors uploaded is fine: whoever sees its link
 * still can't open it.
 */
export async function checkFiles(tx: Pick<Database, 'select'>, ids: string[]): Promise<void> {
	const used = [...new Set(ids.filter(isId))];
	if (!used.length) return;
	const files = await tx
		.select({ name: media.name, access: media.access, upload: media.upload })
		.from(media)
		.where(inArray(media.id, used))
		// Always in the same order, so that two changes never wait for each other.
		.orderBy(asc(media.id))
		.for('share');

	const hidden = files.find(({ access, upload }) => access === 'private' && !upload);
	if (hidden) {
		throw new ContentError(m.is_private_so_visitors_cant_see_it({ name: hidden.name }));
	}
}
