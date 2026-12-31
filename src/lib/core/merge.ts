export type Side = 'mine' | 'theirs';

/** Which side to keep where both changed the same thing, by its key. */
export type Choices = Readonly<Record<string, Side>>;

/** Both sides changed this one differently. Undefined means that it isn't there. */
export interface Conflict<T> {
	key: string;
	base: T | undefined;
	mine: T | undefined;
	theirs: T | undefined;
}

/** What two people made of the same content. */
export interface Versions<T> {
	/** What both started from. */
	base: T;
	mine: T;
	theirs: T;
}

type Values<T> = Readonly<Record<string, T>>;

/**
 * Combines what two people changed. Each entry is taken as a whole: from the side that changed it, and
 * from the one in `choices` if both did. The result has mine for `conflicts`, which are those without a
 * choice.
 */
export function mergeRecords<T>(
	{ base, mine, theirs }: Versions<Values<T>>,
	choices: Choices = {}
): { values: Record<string, T>; conflicts: Conflict<T>[] } {
	const values: Record<string, T> = {};
	const conflicts: Conflict<T>[] = [];

	for (const key of new Set([theirs, mine, base].flatMap((side) => Object.keys(side)))) {
		const entry = { key, base: base[key], mine: mine[key], theirs: theirs[key] };
		let side: Side;
		if (isSame(entry.mine, entry.theirs) || isSame(entry.mine, entry.base)) side = 'theirs';
		else if (isSame(entry.theirs, entry.base)) side = 'mine';
		else {
			side = choices[key] ?? 'mine';
			if (!choices[key]) conflicts.push(entry);
		}

		const value = entry[side];
		if (value !== undefined) values[key] = value;
	}

	return { values, conflicts };
}

/**
 * Puts what is left after a merge in order. If only one side moved something, it has that side's order.
 * What only the other side has goes after the same neighbor as there.
 */
export function mergeOrder(
	{ base, mine, theirs }: Versions<string[]>,
	kept: string[],
	choice?: Side
): { order: string[]; conflict: boolean } {
	const inAll = (key: string) => base.includes(key) && mine.includes(key) && theirs.includes(key);
	const [before, myOrder, theirOrder] = [base, mine, theirs].map((keys) => keys.filter(inAll));
	const isMine = !isSame(myOrder, before);
	const conflict = isMine && !isSame(theirOrder, before) && !isSame(myOrder, theirOrder);

	const [main, other] =
		isMine && !(conflict && choice === 'theirs') ? [mine, theirs] : [theirs, mine];
	const order = main.filter((key) => kept.includes(key));
	other.forEach((key, index) => {
		if (!kept.includes(key) || order.includes(key)) return;
		const neighbor = other.slice(0, index).findLast((before) => order.includes(before));
		order.splice(neighbor === undefined ? 0 : order.indexOf(neighbor) + 1, 0, key);
	});

	return { order, conflict: conflict && !choice };
}

/** Compares JSON. The order of keys doesn't matter, as the database doesn't keep it. */
export function isSame(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;

	const [first, second] = [a, b].map((value) => new Map(Object.entries(value)));
	return (
		first?.size === second?.size &&
		[...(first ?? [])].every(([key, value]) => second?.has(key) && isSame(value, second.get(key)))
	);
}
