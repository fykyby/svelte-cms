export interface Limiter {
	/** Counts an attempt. False if there were already `max` of them in the last `minutes`. */
	allow(key: string, limit: { max: number; minutes: number }): boolean;
}

/** How many keys to remember before looking for those that are over. */
const MANY = 10_000;

/**
 * Counts how often something was done. Only in memory, like the limit on login attempts: each server
 * counts for itself, and starts again when it restarts.
 */
export function createLimiter(now: () => number = Date.now): Limiter {
	const attempts = new Map<string, { count: number; endsAt: number }>();

	return {
		allow(key, { max, minutes }) {
			const time = now();
			if (attempts.size >= MANY) {
				for (const [key, { endsAt }] of attempts) if (endsAt <= time) attempts.delete(key);
			}
			const current = attempts.get(key);
			if (!current || current.endsAt <= time) {
				attempts.set(key, { count: 1, endsAt: time + minutes * 60_000 });
				return max > 0;
			}
			current.count += 1;
			return current.count <= max;
		}
	};
}
