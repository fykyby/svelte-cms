import { expect, it } from 'vitest';
import { describeOthers } from './presence.js';

it('says who else is there', () => {
	const [ada, ben, me] = [
		{ name: 'Ada', self: false },
		{ name: 'Ben', self: false },
		{ name: 'Me', self: true }
	];
	expect(describeOthers([])).toBe('');
	expect(describeOthers([me])).toBe('Open in another tab');
	expect(describeOthers([ada, me])).toBe('Ada is here too');
	expect(describeOthers([ada, ben, me])).toBe('2 others are here');
});
