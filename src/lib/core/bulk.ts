import * as v from 'valibot';
import { m } from '../paraglide/messages.js';

/** Well above the number of rows that a table shows at once. */
export const MAX_ROWS = 100;

export const idsSchema = v.pipe(
	v.array(v.pipe(v.string(), v.uuid())),
	v.minLength(1, m.select_something_first),
	v.maxLength(MAX_ROWS, m.select_fewer_at_once)
);

/** For forms that change several rows of a table. The ids are JSON, as a form field is text. */
export const bulkSchema = v.object({ ids: v.pipe(v.string(), v.parseJson(), idsSchema) });

export interface BulkFailure {
	id: string;
	message: string;
}

/** What happened to each row. One that can't be changed doesn't keep the others from it. */
export interface BulkResult {
	/** The ids of those that were changed. */
	done: string[];
	failed: BulkFailure[];
}
