import { AwsClient } from 'aws4fetch';
import { CACHE_CONTROL, isPrivateKey, type MediaStorage } from './storage.js';

export interface S3Options {
	bucket: string;
	/**
	 * Keeps private files in a bucket of their own, which the same credentials can use. Use it together
	 * with `publicUrl`: private files would otherwise be in a bucket that everyone can read, where only
	 * their random folders hide them.
	 */
	privateBucket?: string;
	accessKeyId: string;
	secretAccessKey: string;
	/** Defaults to `us-east-1`. Cloudflare R2 uses `auto`. */
	region?: string;
	/** For services other than AWS, such as `https://<account>.r2.cloudflarestorage.com`. */
	endpoint?: string;
	/**
	 * Where visitors can load the bucket's files, such as a CDN. Without it the bucket can stay
	 * private, and files go through the app. Private files always do.
	 */
	publicUrl?: string;
	/** A folder in the bucket. */
	prefix?: string;
}

/** Keeps uploaded files in an S3 bucket, or in a service that works like it: R2, MinIO, Spaces and others. */
export function s3(options: S3Options): MediaStorage {
	for (const name of ['bucket', 'accessKeyId', 'secretAccessKey'] as const) {
		if (!options[name]) throw new Error(`s3: \`${name}\` is empty`);
	}

	const {
		bucket,
		privateBucket = bucket,
		accessKeyId,
		secretAccessKey,
		region = 'us-east-1'
	} = options;
	const endpoint = trimSlashes(options.endpoint ?? `https://s3.${region}.amazonaws.com`);
	const prefix = options.prefix ? `${trimSlashes(options.prefix)}/` : '';
	const publicUrl = options.publicUrl && trimSlashes(options.publicUrl);

	const client = new AwsClient({ accessKeyId, secretAccessKey, region, service: 's3', retries: 2 });
	const request = (key: string, init: RequestInit) =>
		client.fetch(`${endpoint}/${isPrivateKey(key) ? privateBucket : bucket}/${prefix}${key}`, init);

	return {
		async put(key, file, { contentType, contentDisposition }) {
			const response = await request(key, {
				method: 'PUT',
				headers: {
					'content-type': contentType,
					'cache-control': isPrivateKey(key) ? 'private, no-store' : CACHE_CONTROL,
					...(contentDisposition && { 'content-disposition': contentDisposition })
				},
				body: file
			});
			if (!response.ok) throw await failure('save', key, response);
		},
		async get(key) {
			const response = await request(key, { method: 'GET' });
			if (response.status === 404) return;
			if (!response.ok) throw await failure('load', key, response);
			return response.body ?? undefined;
		},
		async delete(keys) {
			await Promise.all(
				keys.map(async (key) => {
					const response = await request(key, { method: 'DELETE' });
					if (!response.ok && response.status !== 404) throw await failure('delete', key, response);
				})
			);
		},
		publicUrl: publicUrl ? (key) => `${publicUrl}/${prefix}${key}` : undefined
	};
}

function trimSlashes(value: string): string {
	return value.replace(/^\/+|\/+$/g, '');
}

async function failure(action: string, key: string, response: Response): Promise<Error> {
	const details = (await response.text().catch(() => '')).slice(0, 500);
	return new Error(`S3 could not ${action} "${key}": ${response.status} ${details}`);
}
