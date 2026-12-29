import { toast } from '@fykyby/svelte-ui';
import type { PageSummary } from '../../core/page-settings.js';
import { publishPage } from '../../remote/admin-pages.remote.js';

/**
 * The form that publishes a page. Call it while a component is created, with its `$props.id()`.
 *
 * Forms with the same key are shared. With the page's id as the key, the editor would take over the
 * form of the page list, which stops updating when the list closes.
 */
export function createPublishForm(uid: string, getPage: () => PageSummary) {
	const publish = publishPage.for(uid);

	const form = publish.enhance(async (form) => {
		if (await form.submit()) {
			if (publish.result) toast.success(`${getPage().path} is live`);
		} else toast.error(form.fields.allIssues()?.[0]?.message ?? 'The page could not be published');
	});

	return { publish, form };
}
