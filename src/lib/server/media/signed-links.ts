import { createHmac, timingSafeEqual } from 'node:crypto';
import { MEDIA_FILES_PATH } from '../../core/media.js';

const EXPIRES = 'expires';
const SIGNATURE = 'signature';

const DOWNLOAD = new RegExp(`^${MEDIA_FILES_PATH}/([\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12})/`);

/** Says what it is for, as the secret also signs other things. */
const sign = (secret: string, id: string, expires: number) =>
	createHmac('sha256', secret).update(`cms file link\n${id}\n${expires}`).digest();

/** Adds to the address of a download what lets everyone use it for some minutes. */
export function signLink(secret: string, url: string, minutes: number): string {
	const id = DOWNLOAD.exec(url)?.[1];
	if (!id) throw new Error(`"${url}" is not the address of a file`);
	if (!Number.isFinite(minutes) || minutes <= 0) {
		throw new Error('`minutes` has to be more than 0');
	}
	const expires = Math.ceil(Date.now() / 1000 + minutes * 60);
	const signature = sign(secret, id, expires).toString('hex');
	return `${url.split(/[?#]/)[0]}?${EXPIRES}=${expires}&${SIGNATURE}=${signature}`;
}

/** Whether the app made this address for the file that it leads to, and it still works. */
export function isSigned(secret: string, { pathname, searchParams }: URL): boolean {
	const id = DOWNLOAD.exec(pathname)?.[1];
	const expires = searchParams.get(EXPIRES) ?? '';
	const signature = searchParams.get(SIGNATURE) ?? '';
	if (!id || !/^\d{1,12}$/.test(expires) || !/^[\da-f]{64}$/.test(signature)) return false;
	if (Number(expires) * 1000 <= Date.now()) return false;
	return timingSafeEqual(Buffer.from(signature, 'hex'), sign(secret, id, Number(expires)));
}
