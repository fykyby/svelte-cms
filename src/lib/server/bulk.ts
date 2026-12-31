import type { BulkFailure, BulkResult } from '../core/bulk.js';
import { ContentError } from '../core/content.js';

/**
 * Changes rows one after the other, and collects what is wrong with those that are refused. Anything
 * else is a real failure.
 */
export async function changeEach(
	ids: string[],
	change: (id: string) => Promise<unknown>
): Promise<BulkResult> {
	const done: string[] = [];
	let left = [...new Set(ids)];

	for (;;) {
		const failed: BulkFailure[] = [];
		for (const id of left) {
			try {
				await change(id);
				done.push(id);
			} catch (error) {
				if (!(error instanceof ContentError)) throw error;
				failed.push({ id, message: error.message });
			}
		}
		// Some may only have waited for another one, such as an item that takes over what a `unique`
		// relation of the other pointed to. The order of the rows must not matter.
		if (!failed.length || failed.length === left.length) return { done, failed };
		left = failed.map(({ id }) => id);
	}
}
