import { toast } from '@fykyby/svelte-ui';
import { tick } from 'svelte';
import { m } from '../../paraglide/messages.js';
import type { NewerDraft } from '../../core/revisions.js';

export interface DraftForm {
	submit: () => Promise<boolean>;
	fields: { allIssues: () => { message: string }[] | undefined };
}

/** What an editor gives the dialog that discards its draft. */
export interface DiscardOptions<Content> {
	/** The one that the editor shows. */
	revision: number;
	/** Called instead of discarding if someone else saved something newer than the `revision`. */
	onnewer: (newer: NewerDraft<Content>) => void;
	/** Loads what is live into the editor. */
	ondiscard: () => Promise<void>;
	onclose: () => void;
}

/**
 * Sends an editor's form, and says so if that fails. Afterwards, check that the form has a `result`:
 * without one the session has ended, which `UnsavedGuard` explains.
 */
export async function submitDraft(form: DraftForm): Promise<boolean> {
	try {
		if (await form.submit()) return true;
		toast.error(form.fields.allIssues()?.[0]?.message ?? m.your_changes_could_not_be_saved());
	} catch {
		// Left alone, the error page would take the place of the editor and its changes.
		toast.error(m.your_changes_could_not_be_saved(), { description: m.they_are_still_here() });
	}
	return false;
}

/** Points out the first mistake, once the page shows them. */
export async function showMistakes(container: () => HTMLElement | undefined): Promise<void> {
	toast.error(m.some_fields_need_your_attention());
	await tick();
	const wrong = container()?.querySelector<HTMLElement>('[aria-invalid="true"]');
	wrong?.focus();
	// Dates and times are a group, of which only the parts can have focus.
	if (document.activeElement !== wrong)
		wrong?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
}
