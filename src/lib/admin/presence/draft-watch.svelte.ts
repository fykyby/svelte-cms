import { LEAVE_PATH, type DraftActivity, type DraftTarget } from '../../core/presence.js';
import { watchDraft } from '../../remote/activity.remote.js';
import { createId } from '../create-id.js';
import { pollWhileActive } from './poll-while-active.svelte.js';

const INTERVAL = 5000;

/** Only filled while a page is loaded again, so that a copy of a browser tab doesn't close the first. */
const STORAGE_KEY = 'cms-draft-tab';

/** Follows what others do with a draft while its editor is open. Create it in a component. */
export class DraftWatch {
	/** Undefined until it is known. */
	activity = $state.raw<DraftActivity>();

	constructor(target: DraftTarget) {
		let tab = '';
		/** What this tab was before, if it was loaded again. */
		let replaces: string | undefined;

		$effect(() => {
			replaces = takeStoredTab();
			tab = createId();
			const leave = () => navigator.sendBeacon(LEAVE_PATH, JSON.stringify({ ...target, tab }));

			function hide() {
				storeTab(tab);
				leave();
			}

			/** The browser can keep the page for its Back button. One that has closed can't open again. */
			function show({ persisted }: PageTransitionEvent) {
				if (!persisted) return;
				replaces = takeStoredTab();
				tab = createId();
			}

			window.addEventListener('pagehide', hide);
			window.addEventListener('pageshow', show);
			return () => {
				window.removeEventListener('pagehide', hide);
				window.removeEventListener('pageshow', show);
				leave();
			};
		});

		pollWhileActive(async () => {
			this.activity = await watchDraft({ ...target, tab, replaces });
			return false;
		}, INTERVAL);
	}
}

// The storage can be turned off in the browser. A refresh then counts as another tab.

function storeTab(tab: string): void {
	try {
		sessionStorage.setItem(STORAGE_KEY, tab);
	} catch {
		// See above.
	}
}

function takeStoredTab(): string | undefined {
	try {
		const tab = sessionStorage.getItem(STORAGE_KEY);
		sessionStorage.removeItem(STORAGE_KEY);
		return tab ?? undefined;
	} catch {
		return undefined;
	}
}
