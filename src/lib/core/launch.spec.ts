import { describe, expect, it } from 'vitest';
import { checkLaunch, findOriginProblem } from './launch.js';
import { DEFAULT_IDENTITY } from './site-identity.js';

describe('findOriginProblem', () => {
	it.each([
		'http://localhost:5173',
		'http://192.168.0.10',
		'http://[::1]:3000',
		'https://site.test',
		'https://staging.example.com',
		'https://example-dev.vercel.app',
		'http://example.com'
	])('finds one in %s', (origin) => {
		expect(findOriginProblem(origin)).toBeDefined();
	});

	it.each(['https://example.com', 'https://www.latest-devices.com', 'https://1a.pl'])(
		'finds none in %s',
		(origin) => {
			expect(findOriginProblem(origin)).toBeUndefined();
		}
	);
});

describe('checkLaunch', () => {
	const ready = {
		origin: 'https://example.com',
		hasHomePage: true,
		settings: {
			maintenance: { enabled: false, title: '', text: '' },
			indexed: true,
			notFoundPage: { id: '1', path: '/404', status: 'published' as const },
			errorPage: { id: '2', path: '/error', status: 'published' as const },
			favicon: '1',
			shareImage: '1',
			identity: { ...DEFAULT_IDENTITY, name: 'Example' }
		}
	};
	const findOpen = (changes: Partial<typeof ready.settings>) =>
		checkLaunch({ ...ready, settings: { ...ready.settings, ...changes } })
			.filter(({ done }) => !done)
			.map(({ label }) => label);

	it('is done once everything is set', () => {
		expect(findOpen({})).toEqual([]);
		expect(findOpen({ indexed: false, identity: DEFAULT_IDENTITY })).toEqual([
			'Search Engines',
			'Identity'
		]);
	});

	it('says where to change what is not in the site settings', () => {
		const settings = { ...ready.settings, indexed: false, favicon: null as unknown as string };
		const open = checkLaunch({ ...ready, hasHomePage: false, settings })
			.filter(({ done }) => !done)
			.map(({ label, elsewhere }) => [label, elsewhere?.label]);
		expect(open).toEqual([
			['Home Page', 'Pages'],
			['Search Engines', 'SEO Settings'],
			['Favicon', undefined]
		]);
	});

	it('waits until the pages for errors are live', () => {
		const notFoundPage = { id: '1', path: '/404', status: 'draft' as 'published' };
		expect(findOpen({ notFoundPage })).toEqual(['Not Found Page']);
		expect(findOpen({ errorPage: notFoundPage })).toEqual(['Error Page']);
	});
});
