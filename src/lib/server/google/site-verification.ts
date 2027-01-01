import * as v from 'valibot';
import { report, SearchConsoleError, send } from './send.js';

const SCOPE = 'https://www.googleapis.com/auth/siteverification';
const DOMAIN_PREFIX = 'sc-domain:';

const tokenSchema = v.object({ token: v.pipe(v.string(), v.nonEmpty()) });

/** Google can look for a `<meta>` tag on the home page, or for a DNS record if it is a whole domain. */
export type VerificationMethod = 'tag' | 'dns';

/** Shows Google that a site belongs to the account, which then is one of its owners. */
export interface SiteVerificationApi {
	/** What Google looks for: the `content` of the tag, or the value of the TXT record. */
	getCode: (property: string) => Promise<string>;
	/** Asks Google to look for it now. False if it wasn't there. */
	verify: (property: string) => Promise<boolean>;
}

export const getVerificationMethod = (property: string): VerificationMethod =>
	property.startsWith(DOMAIN_PREFIX) ? 'dns' : 'tag';

/** The domain of a property like `sc-domain:example.com`. */
export const getPropertyDomain = (property: string): string => property.slice(DOMAIN_PREFIX.length);

function describe(property: string) {
	return getVerificationMethod(property) === 'dns'
		? {
				verificationMethod: 'DNS_TXT',
				site: { type: 'INET_DOMAIN', identifier: getPropertyDomain(property) }
			}
		: { verificationMethod: 'META', site: { type: 'SITE', identifier: property } };
}

export function openSiteVerification({
	getToken,
	endpoint
}: {
	getToken: (scope: string) => Promise<string>;
	endpoint?: string;
}): SiteVerificationApi {
	const api = `${endpoint ?? 'https://www.googleapis.com'}/siteVerification/v1`;

	const post = async (path: string, body: object) =>
		send(`${api}/${path}`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${await getToken(SCOPE)}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify(body)
		});

	async function refuse(response: Response): Promise<never> {
		await report(response);
		throw new SearchConsoleError(
			response.status === 403
				? 'Google refused the service account. Turn on the Site Verification API in Google Cloud, and try again after a few minutes.'
				: `Google couldn't verify the site: error ${response.status}.`
		);
	}

	return {
		async getCode(property) {
			const response = await post('token', describe(property));
			if (!response.ok) return refuse(response);
			const result = v.safeParse(tokenSchema, await response.json().catch(() => undefined));
			if (!result.success) {
				throw new SearchConsoleError('Google sent an answer that the CMS does not understand.');
			}
			const { token } = result.output;
			// For a tag, Google sends all of it.
			return /\bcontent=["']([^"']+)["']/i.exec(token)?.[1] ?? token;
		},

		async verify(property) {
			const { site, verificationMethod } = describe(property);
			const response = await post(`webResource?verificationMethod=${verificationMethod}`, { site });
			if (response.ok) return true;
			if (response.status !== 400) return refuse(response);
			await report(response);
			return false;
		}
	};
}
