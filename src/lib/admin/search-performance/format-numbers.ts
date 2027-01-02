import { showNumber } from '../../core/admin-numbers.js';
import type { SearchNumbers } from '../../core/search-performance.js';

/** Such as `4.2%`. */
export const formatRate = ({ ctr }: Pick<SearchNumbers, 'ctr'>) => `${showNumber(ctr * 100, 1)}%`;

/** Such as `8.3`. There is none for what was never in the results. */
export const formatPosition = ({ position }: Pick<SearchNumbers, 'position'>) =>
	position ? showNumber(position, 1) : '–';
