import { toast } from '@fykyby/svelte-ui';
import { m } from '../../paraglide/messages.js';

/** Says that the editor now has what someone else saved. `unsaved` is whether it has more than that. */
export function announceMerge(unsaved: boolean): void {
	toast.info(m.someone_else_saved_changes_too(), {
		description: unsaved
			? m.they_are_combined_with_yours_now_check()
			: m.they_are_in_the_editor_now_check()
	});
}
