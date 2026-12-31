/** `crypto.randomUUID` is missing on sites opened without HTTPS, such as over a local network. */
export function createId(): string {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
		byte.toString(16).padStart(2, '0')
	).join('');
}
