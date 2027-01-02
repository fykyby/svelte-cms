import { dev } from '$app/env';
import {
	BETTER_AUTH_SECRET,
	BODY_SIZE_LIMIT,
	DATABASE_URL,
	EMAIL_FROM,
	GOOGLE_SERVICE_ACCOUNT,
	MEDIA_DIRECTORY,
	ORIGIN,
	PAGE_CACHE_MAX_MEMORY,
	RESEND_API_KEY,
	S3_ACCESS_KEY_ID,
	S3_BUCKET,
	S3_ENDPOINT,
	S3_PRIVATE_BUCKET,
	S3_PUBLIC_URL,
	S3_REGION,
	S3_SECRET_ACCESS_KEY,
	SEARCH_CONSOLE_ENDPOINT,
	SEARCH_CONSOLE_PROPERTY,
	SMTP_HOST,
	SMTP_PASSWORD,
	SMTP_PORT,
	SMTP_USER
} from '$app/env/private';
import {
	createCms,
	localFiles,
	logEmails,
	resend,
	s3,
	searchConsole,
	smtp
} from '#lib/server/index.ts';
import config from './config.ts';

/** Without any of them, users can't reset a password or change their email. */
function chooseEmailSender() {
	const from = EMAIL_FROM ?? '';

	if (SMTP_HOST) {
		return smtp({
			host: SMTP_HOST,
			port: SMTP_PORT ? Number(SMTP_PORT) : undefined,
			user: SMTP_USER,
			password: SMTP_PASSWORD,
			from
		});
	}
	if (RESEND_API_KEY) return resend({ apiKey: RESEND_API_KEY, from });
	if (dev) return logEmails();
}

const email = chooseEmailSender();

export const { handle } = createCms({
	config,
	databaseUrl: DATABASE_URL,
	secret: BETTER_AUTH_SECRET,
	origin: ORIGIN,
	maxUploadSize: BODY_SIZE_LIMIT,
	email,
	// What the showcase's components show only depends on what is live, and on who is logged in.
	pageCache: { maxMemory: PAGE_CACHE_MAX_MEMORY },
	// Visitors get links by email, so they can't have accounts without it.
	visitors: email && {
		signInPath: '/login',
		signUpPath: '/sign-up',
		resetPasswordPath: '/reset-password',
		confirmEmailPath: '/login'
	},
	// Without it, the admin panel only says how to connect Google Search Console.
	searchConsole: GOOGLE_SERVICE_ACCOUNT
		? searchConsole({
				key: GOOGLE_SERVICE_ACCOUNT,
				property: SEARCH_CONSOLE_PROPERTY,
				endpoint: SEARCH_CONSOLE_ENDPOINT
			})
		: undefined,
	storage: S3_BUCKET
		? s3({
				bucket: S3_BUCKET,
				privateBucket: S3_PRIVATE_BUCKET,
				accessKeyId: S3_ACCESS_KEY_ID ?? '',
				secretAccessKey: S3_SECRET_ACCESS_KEY ?? '',
				region: S3_REGION,
				endpoint: S3_ENDPOINT,
				publicUrl: S3_PUBLIC_URL
			})
		: localFiles(MEDIA_DIRECTORY ?? 'media')
});
