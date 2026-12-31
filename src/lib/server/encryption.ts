import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

/** `purpose` gives everything that is encrypted a key of its own. */
const getKey = (secret: string, purpose: string) =>
	Buffer.from(hkdfSync('sha256', secret, '', `@fykyby/svelte-cms/${purpose}`, 32));

/** For secrets in the database, so that a copy of it isn't enough to use them. */
export function encrypt(text: string, secret: string, purpose: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv(ALGORITHM, getKey(secret, purpose), iv);
	const content = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
	return [iv, cipher.getAuthTag(), content].map((part) => part.toString('base64url')).join('.');
}

/** Undefined if it was changed, or encrypted with another secret. */
export function decrypt(encrypted: string, secret: string, purpose: string): string | undefined {
	try {
		const [iv, tag, content] = encrypted.split('.').map((part) => Buffer.from(part, 'base64url'));
		if (!iv || !content || tag?.length !== 16) return;
		const decipher = createDecipheriv(ALGORITHM, getKey(secret, purpose), iv);
		decipher.setAuthTag(tag);
		return Buffer.concat([decipher.update(content), decipher.final()]).toString('utf8');
	} catch {
		return undefined;
	}
}
