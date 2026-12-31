export interface OwnerOptions {
	/** The id of a user. What belongs to others counts as missing. */
	owner?: string;
}

/**
 * Whose items or files to find. An owner that is there but undefined is a mistake, such as when nobody
 * is logged in, and must not find those of everyone.
 */
export function readOwner(options: OwnerOptions): string | undefined {
	if ('owner' in options && !options.owner) {
		throw new Error(
			'`owner` has to be the id of a user. Leave it out to find what belongs to anyone'
		);
	}
	return options.owner;
}
