import * as v from 'valibot';
import { m } from '../paraglide/messages.js';
import type { StructuredData } from './structured-data.js';

export const OWNER_KINDS = {
	Organization: m.a_company_or_organization,
	Person: m.a_person
};

export type OwnerKind = keyof typeof OWNER_KINDS;

/** Who runs the site, for search engines and shared links. */
export interface SiteIdentity {
	/** Of the site and who runs it. Empty until one is saved. */
	name: string;
	kind: OwnerKind;
	email: string;
	phone: string;
	/** The addresses of official pages elsewhere, like on LinkedIn. */
	profiles: string[];
}

export const DEFAULT_IDENTITY: SiteIdentity = {
	name: '',
	kind: 'Organization',
	email: '',
	phone: '',
	profiles: []
};

/** One address on each line. */
export const readProfiles = (text: string): string[] => [
	...new Set(
		text
			.split('\n')
			.map((line) => line.trim())
			.filter(Boolean)
	)
];

const isWebAddress = (text: string) => /^https?:\/\//i.test(text) && URL.canParse(text);

export const saveIdentitySchema = v.object({
	name: v.optional(
		v.pipe(v.string(), v.trim(), v.maxLength(200, m.use_at_most_200_characters)),
		''
	),
	kind: v.optional(v.picklist(Object.keys(OWNER_KINDS) as OwnerKind[]), 'Organization'),
	/** The id of an image. Empty for none. */
	logo: v.optional(v.union([v.literal(''), v.pipe(v.string(), v.uuid())]), ''),
	email: v.optional(
		v.pipe(
			v.string(),
			v.trim(),
			v.union([v.literal(''), v.pipe(v.string(), v.email())], m.enter_a_valid_email_address)
		),
		''
	),
	phone: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(50, m.use_at_most_50_characters)), ''),
	profiles: v.optional(
		v.pipe(
			v.string(),
			v.maxLength(5000, m.use_fewer_addresses),
			v.check(
				(text) => readProfiles(text).every(isWebAddress),
				m.enter_full_addresses_starting_with_https_one
			)
		),
		''
	)
});

export interface DescribedSite {
	identity: SiteIdentity;
	/** The full address of the logo. */
	logo?: string;
	/** The full address of the home page. */
	url: string;
	/** Such as `en`. */
	locale: string;
}

/** What to refer to the owner by. Undefined until the site has a name. */
export function getOwnerId({ identity, url }: Pick<DescribedSite, 'identity' | 'url'>) {
	return identity.name ? { '@id': `${url}#owner` } : undefined;
}

/** The site and who runs it. Empty until it has a name. */
export function describeSite({ identity, logo, url, locale }: DescribedSite): StructuredData[] {
	const owner = getOwnerId({ identity, url });
	if (!owner) return [];
	const { name, kind, email, phone, profiles } = identity;
	return [
		{
			'@type': kind,
			...owner,
			name,
			url,
			// People have no logo.
			[kind === 'Person' ? 'image' : 'logo']: logo,
			email: email || undefined,
			telephone: phone || undefined,
			sameAs: profiles.length ? profiles : undefined
		},
		{ '@type': 'WebSite', '@id': `${url}#website`, name, url, inLanguage: locale, publisher: owner }
	];
}
