import * as v from 'valibot';
import {
	array,
	select,
	showFields,
	text,
	time,
	type FieldValues,
	type StoredValues,
	type TextField
} from './fields.js';
import { getOwnerId, type DescribedSite } from './site-identity.js';
import type { StructuredData } from './structured-data.js';

/** What a place can be, with the names from schema.org. The admin panel shows them as words. */
const LOCATION_TYPES = [
	'LocalBusiness',
	'AccountingService',
	'AutoRepair',
	'Bakery',
	'BarOrPub',
	'BeautySalon',
	'CafeOrCoffeeShop',
	'ChildCare',
	'Dentist',
	'EmploymentAgency',
	'ExerciseGym',
	'FinancialService',
	'HairSalon',
	'HomeAndConstructionBusiness',
	'Hotel',
	'LegalService',
	'MedicalClinic',
	'Pharmacy',
	'RealEstateAgent',
	'Restaurant',
	'Store',
	'TravelAgency',
	'VeterinaryCare'
] as const;

const WEEK = [
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday',
	'Sunday'
] as const;

export type Weekday = (typeof WEEK)[number];

const DAYS = {
	'monday-to-friday': WEEK.slice(0, 5),
	'every-day': [...WEEK],
	weekend: WEEK.slice(5),
	monday: ['Monday'],
	tuesday: ['Tuesday'],
	wednesday: ['Wednesday'],
	thursday: ['Thursday'],
	friday: ['Friday'],
	saturday: ['Saturday'],
	sunday: ['Sunday']
} satisfies Record<string, Weekday[]>;

/** Adds a check to a field, for what isn't empty. */
function checked(field: TextField, isValid: (value: string) => boolean, message: string) {
	const schema = v.pipe(
		field.schema,
		v.check((value) => !value.trim() || isValid(value.trim()), message)
	);
	return { ...field, schema };
}

/** Reads `52.2297, 21.0122`, as maps show it. */
export function readCoordinates(
	value: string
): { latitude: number; longitude: number } | undefined {
	const match = /^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/.exec(value.trim());
	if (!match) return;
	const [latitude, longitude] = [Number(match[1]), Number(match[2])];
	return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
		? { latitude, longitude }
		: undefined;
}

const LOCATION_FIELDS = {
	name: text({ label: 'Name, if it has one of its own' }),
	type: select(LOCATION_TYPES, { label: 'What it is' }),
	street: text({ label: 'Street and number', required: true }),
	postalCode: text(),
	city: text({ required: true }),
	region: text({ label: 'Region or state' }),
	country: checked(
		text({ label: 'Country, as two letters such as PL', required: true }),
		(value) => /^[a-z]{2}$/i.test(value),
		'Enter the two letters of the country, such as PL'
	),
	phone: text({ label: 'Phone, with the country code' }),
	email: checked(
		text(),
		(value) => v.is(v.pipe(v.string(), v.email()), value),
		'Enter a valid email address'
	),
	coordinates: checked(
		text({ label: 'Coordinates, such as 52.2297, 21.0122' }),
		(value) => readCoordinates(value) !== undefined,
		'Enter the latitude and longitude, such as 52.2297, 21.0122'
	),
	serviceArea: text({ label: 'Areas it serves, with commas between them' }),
	hours: array(
		{
			days: select(Object.keys(DAYS) as [keyof typeof DAYS, ...(keyof typeof DAYS)[]]),
			opens: time({ required: true }),
			closes: time({ required: true })
		},
		{ label: 'Opening hours', max: 30 }
	)
};

/** The one field of the form that edits them. */
export const LOCATIONS_FIELDS = {
	locations: array(LOCATION_FIELDS, { label: 'Locations', max: 100 })
};

export type StoredLocation = StoredValues<typeof LOCATION_FIELDS>;

export interface OpeningHours {
	/** In the language of the site, such as `Monday – Friday`. */
	label: string;
	days: Weekday[];
	/** Such as `09:00`. */
	opens: string;
	/** Before `opens` if it is open past midnight. */
	closes: string;
}

/** A place where visitors can come, as apps get it. What isn't known is an empty string. */
export interface Location extends Omit<
	FieldValues<typeof LOCATION_FIELDS>,
	'coordinates' | 'hours' | 'serviceArea'
> {
	coordinates?: { latitude: number; longitude: number };
	/** Such as cities. Empty if it isn't said. */
	serviceArea: string[];
	hours: OpeningHours[];
}

/** They are sent as JSON in one form field, as they are lists in a list. */
export const saveLocationsSchema = v.object({
	locations: v.pipe(
		v.string(),
		v.maxLength(200_000, 'These are too many'),
		v.parseJson(undefined, 'The locations could not be read'),
		LOCATIONS_FIELDS.locations.schema
	)
});

/** January 1, 2024 was a Monday. */
const nameDay = (day: Weekday, locale: string) =>
	new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
		new Date(Date.UTC(2024, 0, 1 + WEEK.indexOf(day)))
	);

/** What apps get for the saved locations. `name` is that of the site, for those without their own. */
export function showLocations(
	stored: unknown,
	{ name, locale }: { name: string; locale: string }
): Location[] {
	const { locations } = showFields(LOCATIONS_FIELDS, { locations: stored }, new Map());
	return locations.map(({ coordinates, serviceArea, hours, ...location }) => ({
		...location,
		name: location.name.trim() || name,
		country: location.country.trim().toUpperCase(),
		coordinates: readCoordinates(coordinates),
		serviceArea: serviceArea
			.split(',')
			.map((area) => area.trim())
			.filter(Boolean),
		hours: hours
			.filter(({ opens, closes }) => opens && closes)
			.map(({ days: key, opens, closes }) => {
				const days = DAYS[key];
				const ends = [...new Set([days[0], days.at(-1)])].filter((day) => day !== undefined);
				return {
					label: ends.map((day) => nameDay(day, locale)).join(' – '),
					days: [...days],
					opens,
					closes
				};
			})
	}));
}

/** Says where a business is and when it is open. One without a name is left out, as it needs one. */
export function describeLocations(
	locations: Location[],
	site: Pick<DescribedSite, 'identity' | 'url' | 'logo'>
): StructuredData[] {
	const owner = site.identity.kind === 'Organization' ? getOwnerId(site) : undefined;
	return locations
		.filter(({ name }) => name)
		.map((location, index) => ({
			'@type': location.type,
			'@id': `${site.url}#location-${index + 1}`,
			name: location.name,
			url: site.url,
			image: site.logo,
			parentOrganization: owner,
			telephone: location.phone || undefined,
			email: location.email || undefined,
			address: {
				'@type': 'PostalAddress',
				streetAddress: location.street,
				postalCode: location.postalCode || undefined,
				addressLocality: location.city,
				addressRegion: location.region || undefined,
				addressCountry: location.country
			},
			geo: location.coordinates && { '@type': 'GeoCoordinates', ...location.coordinates },
			areaServed: location.serviceArea.length ? location.serviceArea : undefined,
			openingHoursSpecification: location.hours.length
				? location.hours.map(({ days, opens, closes }) => ({
						'@type': 'OpeningHoursSpecification',
						dayOfWeek: days,
						opens,
						closes
					}))
				: undefined
		}));
}
