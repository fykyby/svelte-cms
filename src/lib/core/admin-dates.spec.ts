import { expect, it } from 'vitest';
import { showDate, showMoment } from './admin-dates.js';

it('shows dates with the year first, where the browser is', () => {
	const moment = new Date(2026, 0, 5, 9, 30);
	expect(showDate(moment)).toBe('2026-01-05');
	expect(showMoment(moment)).toMatch(/^2026-01-05, 0?9:30/);
});
