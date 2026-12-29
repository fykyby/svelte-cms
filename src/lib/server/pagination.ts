import { PER_PAGE, type Paginated } from '../core/pagination.js';

/** For `requested(list, …)`: more lists than this are never open at once. */
export const MAX_REFRESHES = 5;

/** Loads one page of a list. Past the end, such as after deleting items, it is the last one. */
export async function paginate<T>(
	page: number,
	counting: PromiseLike<number>,
	load: (range: { limit: number; offset: number }) => PromiseLike<T[]>
): Promise<Paginated<T>> {
	const total = await counting;
	const current = Math.min(page, Math.max(1, Math.ceil(total / PER_PAGE)));
	const items = await load({ limit: PER_PAGE, offset: (current - 1) * PER_PAGE });

	return { items, total, page: current };
}
