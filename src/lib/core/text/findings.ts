import { nameSome, shorten } from '../seo.js';

/** Something in a text that could be better. */
export interface TextFinding {
	text: string;
	/** The passages it is about, just as they are in the text. */
	excerpts: string[];
}

/** A finding in one line, for lists. */
export const describeFinding = ({ text, excerpts }: TextFinding): string =>
	excerpts.length
		? `${text}: ${nameSome(
				excerpts.map((excerpt) => `“${shorten(excerpt, 60)}”`),
				2
			)}`
		: text;

export const count = (number: number, one: string, many = `${one}s`): string =>
	`${number} ${number === 1 ? one : many}`;
