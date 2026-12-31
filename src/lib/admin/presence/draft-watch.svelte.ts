import { LEAVE_PATH, type DraftActivity, type DraftTarget } from '../../core/presence.js';
import { watchDraft } from '../../remote/activity.remote.js';
import { createId } from '../create-id.js';
import { pollWhileActive } from './poll-while-active.svelte.js';

const INTERVAL = 5000;

/** Only filled while a page is loaded again, so that a copy of a browser tab gets an id of its own. */
const STORAGE_KEY = 'cms-draft-tab';

/** Follows what others do with a draft while its editor is open. Create it in a component. */
export class DraftWatch {
	/** Undefined until it is known. */
	activity = $state.raw<DraftActivity>();

	constructor(target: DraftTarget) {
		let tab = '';
		let request: Promise<unknown> = Promise.resolve();

		$effect(() => {
			// After a refresh it is still the same tab, not another one.
			tab = takeStoredTab() ?? createId();
			const leave = () => navigator.sendBeacon(LEAVE_PATH, tab);

			function hide() {
				storeTab(tab);
				leave();
			}

			window.addEventListener('pagehide', hide);
			return () => {
				window.removeEventListener('pagehide', hide);
				// One that is still on its way would sign it in again.
				void request.then(leave, leave);
			};
		});

		pollWhileActive(async () => {
			const watching = watchDraft({ ...target, tab });
			request = watching;
			this.activity = await watching;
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
