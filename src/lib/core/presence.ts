import * as v from 'valibot';

/** The kinds of content that have a draft and an editor. */
export const DRAFT_KINDS = ['page', 'item', 'sharedBlock', 'layout'] as const;

export interface DraftTarget {
	kind: (typeof DRAFT_KINDS)[number];
	/** The name of a layout, or the id of anything else. */
	id: string;
}

/** Where an editor says that it closes. Browsers cancel remote functions when a page goes away. */
export const LEAVE_PATH = '/_/activity/leave';

/** Random, and new each time an editor opens: someone can have the same one open twice. */
export const tabSchema = v.pipe(v.string(), v.regex(/^[0-9a-f]{32}$/));

/** What an open editor sends every few seconds. */
export const watchDraftSchema = v.object({
	kind: v.picklist(DRAFT_KINDS),
	id: v.pipe(v.string(), v.nonEmpty(), v.maxLength(200)),
	tab: tabSchema
});

export interface Person {
	name: string;
	/** The same user, in another tab. */
	self: boolean;
}

/** What happens to a draft while an editor has it open. */
export interface DraftActivity {
	revision: number;
	/** Who saved that revision. Null if nobody knows, such as when a script did. */
	savedBy: Person | null;
	/** Who else has it open, each person once. */
	others: Person[];
}

/** Who else is there, in a few words. Empty if nobody is. */
export function describeOthers(others: Person[]): string {
	const people = others.filter(({ self }) => !self);
	if (people.length > 1) return `${people.length} others are here`;
	if (people[0]) return `${people[0].name} is here too`;
	return others.length ? 'Open in another tab' : '';
}
