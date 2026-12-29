/** Turns a name from code into a label: `siteName` into `Site name`. */
export function toLabel(name: string): string {
	const words = name
		.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.trim()
		.toLowerCase();

	return words.charAt(0).toUpperCase() + words.slice(1);
}
