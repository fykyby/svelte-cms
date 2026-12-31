import type { SearchNumbers } from '../../core/search-performance.js';

/** Such as `4.2%`. */
export const formatRate = ({ ctr }: Pick<SearchNumbers, 'ctr'>) => `${(ctr * 100).toFixed(1)}%`;

/** Such as `8.3`. There is none for what was never in the results. */
export const formatPosition = ({ position }: Pick<SearchNumbers, 'position'>) =>
	position ? position.toFixed(1) : '–';

/** Saved days have no time zone, so they are shown in the same one that they are read in. */
export const formatDay = (day: string) =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
