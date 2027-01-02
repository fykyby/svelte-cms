import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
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

/** What a place can be, with the names from schema.org. */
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

const LOCATION_TYPE_LABELS: Record<(typeof LOCATION_TYPES)[number], () => string> = {
	LocalBusiness: m.business_local_business,
	AccountingService: m.business_accounting_service,
	AutoRepair: m.business_auto_repair,
	Bakery: m.business_bakery,
	BarOrPub: m.business_bar_or_pub,
	BeautySalon: m.business_beauty_salon,
	CafeOrCoffeeShop: m.business_cafe_or_coffee_shop,
	ChildCare: m.business_child_care,
	Dentist: m.business_dentist,
	EmploymentAgency: m.business_employment_agency,
	ExerciseGym: m.business_exercise_gym,
	FinancialService: m.business_financial_service,
	HairSalon: m.business_hair_salon,
	HomeAndConstructionBusiness: m.business_home_and_construction_business,
	Hotel: m.business_hotel,
	LegalService: m.business_legal_service,
	MedicalClinic: m.business_medical_clinic,
	Pharmacy: m.business_pharmacy,
	RealEstateAgent: m.business_real_estate_agent,
	Restaurant: m.business_restaurant,
	Store: m.business_store,
	TravelAgency: m.business_travel_agency,
	VeterinaryCare: m.business_veterinary_care
};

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

const DAY_LABELS: Record<keyof typeof DAYS, () => string> = {
	'monday-to-friday': m.days_monday_to_friday,
	'every-day': m.days_every_day,
	weekend: m.days_weekend,
	monday: m.days_monday,
	tuesday: m.days_tuesday,
	wednesday: m.days_wednesday,
	thursday: m.days_thursday,
	friday: m.days_friday,
	saturday: m.days_saturday,
	sunday: m.days_sunday
};

/** Adds a check to a field, for what isn't empty. */
function checked(field: TextField, isValid: (value: string) => boolean, message: () => string) {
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
	name: text({ label: m.name_if_it_has_one_of_its }),
	type: select(LOCATION_TYPES, {
		label: m.what_it_is,
		labels: LOCATION_TYPE_LABELS
	}),
	street: text({ label: m.street_and_number, required: true }),
	postalCode: text({ label: m.postal_code }),
	city: text({ label: m.city, required: true }),
	region: text({ label: m.region_or_state }),
	country: checked(
		text({ label: m.country_as_two_letters_such_as_pl, required: true }),
		(value) => /^[a-z]{2}$/i.test(value),
		m.enter_the_two_letters_of_the_country
	),
	phone: text({ label: m.phone_with_the_country_code }),
	email: checked(
		text({ label: m.email_of_location }),
		(value) => v.is(v.pipe(v.string(), v.email()), value),
		m.enter_a_valid_email_address
	),
	coordinates: checked(
		text({ label: m.coordinates_such_as_52_2297_21_0122 }),
		(value) => readCoordinates(value) !== undefined,
		m.enter_the_latitude_and_longitude_such_as
	),
	serviceArea: text({ label: m.areas_it_serves_with_commas_between_them }),
	hours: array(
		{
			days: select(Object.keys(DAYS) as [keyof typeof DAYS, ...(keyof typeof DAYS)[]], {
				label: m.days,
				labels: DAY_LABELS
			}),
			opens: time({ label: m.opens, required: true }),
			closes: time({ label: m.closes, required: true })
		},
		{ label: m.opening_hours, max: 30 }
	)
};

/** The one field of the form that edits them. */
export const LOCATIONS_FIELDS = {
	locations: array(LOCATION_FIELDS, { label: m.locations, max: 100 })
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
		v.maxLength(200_000, m.these_are_too_many),
		v.parseJson(undefined, m.the_locations_could_not_be_read),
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
