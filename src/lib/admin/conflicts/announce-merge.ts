import { toast } from '@fykyby/svelte-ui';

/** Says that the editor now has what someone else saved. `unsaved` is whether it has more than that. */
export function announceMerge(unsaved: boolean): void {
	toast.info('Someone else saved changes too', {
		description: unsaved
			? 'They are combined with yours now. Check the result, then save again.'
			: 'They are in the editor now. Check them before you publish.'
	});
}
