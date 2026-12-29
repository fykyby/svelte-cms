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
	MAX_UPLOAD_SIZE: {
		description:
			'The largest file for the media library, like `20M`. Defaults to `100M`. `BODY_SIZE_LIMIT` has to be a little higher.',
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
	S3_BUCKET: {
		description: 'Keeps uploaded files in this S3 bucket instead of a folder.',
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
