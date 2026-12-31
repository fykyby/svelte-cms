export interface Word {
	text: string;
	/** Where it is in the text. */
	start: number;
	end: number;
}

/** `don't` and `3.5` are one word, and `well-known` is two. */
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’.][\p{L}\p{M}\p{N}]+)*/gu;

export const findWords = (text: string): Word[] =>
	[...text.matchAll(WORD)].map(({ 0: word, index }) => ({
		text: word,
		start: index,
		end: index + word.length
	}));

export const countWords = (text: string): number => text.match(WORD)?.length ?? 0;
