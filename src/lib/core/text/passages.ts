import { isRecord } from '../guards.js';

/** Between texts that aren't next to each other on a page. */
const GAP = '\0';

const removeSpaces = (text: string) => text.replace(/\s+/g, '');

/** All texts in the values of an editor, also those in lists and rich text. */
function joinTexts(value: unknown): string {
	if (typeof value === 'string') return value + GAP;
	if (Array.isArray(value)) return value.map(joinTexts).join('') + GAP;
	if (!isRecord(value)) return '';
	// Bold words and links are parts of a rich text of their own, but belong to the same sentence.
	if (value.type === 'text' && typeof value.text === 'string') return value.text;
	if (value.type === 'hardBreak') return ' ';
	return Object.values(value).map(joinTexts).join('') + GAP;
}

/** Whether a passage of a page was typed in these values. Spaces can differ. */
export function hasPassage(values: unknown, passage: string): boolean {
	const wanted = removeSpaces(passage);
	return !!wanted && removeSpaces(joinTexts(values)).includes(wanted);
}
