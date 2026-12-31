export type BulkAction = 'publish' | 'unpublish' | 'delete';

/** Whether search engines can list something. */
export type SearchAction = 'show' | 'hide';

/** What the rows of a table are called, such as `page` and `pages`. */
export interface Noun {
	one: string;
	many: string;
}

export const count = (number: number, { one, many }: Noun): string =>
	`${number} ${number === 1 ? one : many}`;
