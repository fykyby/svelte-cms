interface Token {
	value: string;
	/** For how many seconds it works. */
	seconds: number;
}

/** Uses each token for most of the time that it works, and asks for one only once at a time. */
export function createTokenCache(request: (scope: string) => Promise<Token>) {
	const tokens = new Map<string, { token: Promise<Token>; askedAt: number }>();

	return async (scope: string): Promise<string> => {
		const known = tokens.get(scope);
		if (known) {
			const { value, seconds } = await known.token;
			if (Date.now() < known.askedAt + seconds * 1000 * 0.8) return value;
		}
		// Another request may have asked for a new one in the meantime.
		const latest = tokens.get(scope);
		if (latest && latest !== known) return (await latest.token).value;

		const token = request(scope);
		tokens.set(scope, { token, askedAt: Date.now() });
		token.catch(() => tokens.delete(scope));
		return (await token).value;
	};
}
