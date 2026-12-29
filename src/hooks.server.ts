import {
	BETTER_AUTH_SECRET,
	DATABASE_URL,
	MAX_UPLOAD_SIZE,
	MEDIA_DIRECTORY,
	ORIGIN,
	S3_ACCESS_KEY_ID,
	S3_BUCKET,
	S3_ENDPOINT,
	S3_PUBLIC_URL,
	S3_REGION,
	S3_SECRET_ACCESS_KEY
} from '$app/env/private';
import { createCms, localFiles, s3 } from '#lib/server/index.ts';
import config from './cms/config.ts';

export const { handle } = createCms({
	config,
	databaseUrl: DATABASE_URL,
	secret: BETTER_AUTH_SECRET,
	origin: ORIGIN,
	maxUploadSize: MAX_UPLOAD_SIZE,
	storage: S3_BUCKET
		? s3({
				bucket: S3_BUCKET,
				accessKeyId: S3_ACCESS_KEY_ID ?? '',
				secretAccessKey: S3_SECRET_ACCESS_KEY ?? '',
				region: S3_REGION,
				endpoint: S3_ENDPOINT,
				publicUrl: S3_PUBLIC_URL
			})
		: localFiles(MEDIA_DIRECTORY ?? 'media')
});
