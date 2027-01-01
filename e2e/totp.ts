import { createHmac } from 'node:crypto';

/** What an authenticator app shows for the key of an account. */
export function readAppCode(key: string): string {
	const bits = [...key]
		.map((letter) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter))
		.map((value) => value.toString(2).padStart(5, '0'))
		.join('');
	const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));

	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
	const hash = createHmac('sha1', secret).update(counter).digest();
	const number = hash.readUInt32BE((hash.at(-1) ?? 0) & 15) & 0x7fffffff;
	return String(number % 1_000_000).padStart(6, '0');
}

/** A code that is wrong for sure, also if the time moves on. */
export const wrongCode = (key: string) =>
	String((Number(readAppCode(key)) + 500_000) % 1_000_000).padStart(6, '0');
