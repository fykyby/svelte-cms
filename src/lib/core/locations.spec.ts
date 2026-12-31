import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
	describeLocations,
	readCoordinates,
	saveLocationsSchema,
	showLocations
} from './locations.js';
import { DEFAULT_IDENTITY } from './site-identity.js';

const office = {
	street: 'Długa 1',
	city: 'Gdańsk',
	country: 'pl',
	coordinates: '54.35, 18.65',
	serviceArea: 'Gdańsk, Sopot,',
	hours: [
		{ days: 'monday-to-friday', opens: '09:00', closes: '17:00' },
		{ days: 'saturday', opens: '10:00', closes: '14:00' }
	]
};
const site = { name: 'Acme', locale: 'en' };

describe('readCoordinates', () => {
	it('reads what maps show', () => {
		expect(readCoordinates('52.2297, 21.0122')).toEqual({ latitude: 52.2297, longitude: 21.0122 });
		expect(readCoordinates('-33.8,151.2')).toEqual({ latitude: -33.8, longitude: 151.2 });
	});

	it.each(['', 'Warsaw', '52.2', '91, 0', '0, 181'])('refuses "%s"', (value) => {
		expect(readCoordinates(value)).toBeUndefined();
	});
});

describe('saveLocationsSchema', () => {
	const findIssues = (location: object) =>
		v
			.safeParse(saveLocationsSchema, { locations: JSON.stringify([location]) })
			.issues?.map(({ message }) => message) ?? [];

	it('accepts an address with opening hours', () => {
		expect(findIssues(office)).toEqual([]);
	});

	it('says what is wrong', () => {
		expect(findIssues({ ...office, country: 'Poland' })).toEqual([
			'Enter the two letters of the country, such as PL'
		]);
		expect(findIssues({ ...office, email: 'nobody' })).toEqual(['Enter a valid email address']);
		expect(findIssues({ ...office, coordinates: 'here' })).toHaveLength(1);
		expect(findIssues({ ...office, street: '' })).toEqual(['This field is required']);
		expect(findIssues({ ...office, hours: [{ opens: '09:00' }] })).toHaveLength(1);
		expect(v.is(saveLocationsSchema, { locations: 'no JSON' })).toBe(false);
	});
});

describe('showLocations', () => {
	it('fills in what the site knows, in its language', () => {
		const [shown] = showLocations([office], site);
		expect(shown).toMatchObject({
			name: 'Acme',
			type: 'LocalBusiness',
			country: 'PL',
			phone: '',
			coordinates: { latitude: 54.35, longitude: 18.65 }
		});
		expect(shown?.hours.map(({ label }) => label)).toEqual(['Monday – Friday', 'Saturday']);
		const [polish] = showLocations([{ ...office, name: 'Biuro' }], { ...site, locale: 'pl' });
		expect(polish?.name).toBe('Biuro');
		expect(polish?.hours[0]?.label).toBe('poniedziałek – piątek');
	});

	it('never fails on what was saved', () => {
		expect(showLocations(null, site)).toEqual([]);
		expect(showLocations([null], site)).toHaveLength(1);
	});
});

describe('describeLocations', () => {
	const identity = { ...DEFAULT_IDENTITY, name: 'Acme' };
	const url = 'https://site.test/';

	it('describes each one for search engines', () => {
		const [described] = describeLocations(showLocations([office], site), { identity, url });
		expect(described).toMatchObject({
			'@type': 'LocalBusiness',
			'@id': `${url}#location-1`,
			name: 'Acme',
			parentOrganization: { '@id': `${url}#owner` },
			address: { streetAddress: 'Długa 1', addressLocality: 'Gdańsk', addressCountry: 'PL' },
			areaServed: ['Gdańsk', 'Sopot'],
			geo: { latitude: 54.35, longitude: 18.65 }
		});
		expect(described?.openingHoursSpecification).toMatchObject([
			{ dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00' },
			{ dayOfWeek: ['Saturday'], closes: '14:00' }
		]);
	});

	it('leaves out one without a name, and a person as its organization', () => {
		const nameless = showLocations([office], { ...site, name: '' });
		expect(describeLocations(nameless, { identity: DEFAULT_IDENTITY, url })).toEqual([]);
		const person = { ...identity, kind: 'Person' as const };
		const [described] = describeLocations(showLocations([office], site), { identity: person, url });
		expect(described?.parentOrganization).toBeUndefined();
	});
});
