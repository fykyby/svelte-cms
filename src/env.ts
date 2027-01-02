import { defineEnvVars } from '@sveltejs/kit/env';

/** An empty line in `.env` counts as not set. */
const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	ORIGIN: {
		description: 'The app origin (base URL), e.g. `http://localhost:5173`.'
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign tokens. For production use 32 characters generated with high entropy. See [Better Auth installation](https://www.better-auth.com/docs/installation).'
	},
	MEDIA_DIRECTORY: {
		description: 'The folder for uploaded files. Defaults to `media`.',
		schema: optional
	},
	BODY_SIZE_LIMIT: {
		description:
			'The largest request that the server accepts, like `20M`, and so the largest file for the media library. Without it, the server refuses requests over 512 KB.',
		schema: optional
	},
	PAGE_CACHE_MAX_MEMORY: {
		description: 'How much memory the page cache can use, like `100M`. Defaults to `50M`.',
		schema: optional
	},
	EMAIL_FROM: {
		description: 'The sender of emails, like `My site <cms@example.com>`.',
		schema: optional
	},
	SMTP_HOST: { description: 'Sends emails through this SMTP server.', schema: optional },
	SMTP_PORT: { description: 'Defaults to 587.', schema: optional },
	SMTP_USER: { schema: optional },
	SMTP_PASSWORD: { schema: optional },
	RESEND_API_KEY: {
		description: 'Sends emails through Resend, if there is no `SMTP_HOST`.',
		schema: optional
	},
	CONTACT_EMAIL: {
		description: 'Who gets the messages of the contact form. Without it, they are only saved.',
		schema: optional
	},
	GOOGLE_SERVICE_ACCOUNT: {
		description:
			'The JSON key of a Google service account. Lets admins connect Google Search Console, to see how people find the site.',
		schema: optional
	},
	SEARCH_CONSOLE_PROPERTY: {
		description:
			'Like `sc-domain:example.com`, to see the numbers of a whole domain, which needs a DNS record. Defaults to the address of the site.',
		schema: optional
	},
	SEARCH_CONSOLE_ENDPOINT: { description: 'Stands in for Google in tests.', schema: optional },
	S3_BUCKET: {
		description: 'Keeps uploaded files in this S3 bucket instead of a folder.',
		schema: optional
	},
	S3_PRIVATE_BUCKET: {
		description:
			'Keeps private files in another bucket. Needed with `S3_PUBLIC_URL`, which makes all of `S3_BUCKET` public.',
		schema: optional
	},
	S3_ACCESS_KEY_ID: { schema: optional },
	S3_SECRET_ACCESS_KEY: { schema: optional },
	S3_REGION: { description: 'Defaults to `us-east-1`.', schema: optional },
	S3_ENDPOINT: {
		description: 'For services other than AWS, such as Cloudflare R2 or MinIO.',
		schema: optional
	},
	S3_PUBLIC_URL: {
		description:
			'Where visitors can load the bucket, such as a CDN. Without it, files go through the app.',
		schema: optional
	}
});
