import { toast } from '@fykyby/svelte-ui';
import { getContext, onMount, setContext, tick } from 'svelte';
import { m } from '../../paraglide/messages.js';
import { SEO_HASH } from '../../core/paths.js';
import { getAccess } from '../access.js';
import { markPassage, showPassage } from './passages.js';

/** A new object each time that one is chosen, so that the same one can be shown again. */
interface ShownPassage {
	text: string;
}

const KEY = Symbol('shown passage');

/** Rich text loads its editor first, so a passage in it takes a moment to be there. */
const TRIES = 30;
const WAIT_MS = 100;

/** The passage that an editor shows, for lists to unfold the items that have it. */
export const getShownPassage = (): (() => ShownPassage | undefined) | undefined => getContext(KEY);

/** The panel for SEO in an editor. Create it in the component of the editor. */
export class SeoView {
	open = $state(false);
	/** Whether the role lets someone open it. */
	readonly allowed = getAccess().can('seo-check.view');
	/** The one that was chosen last. */
	passage = $state.raw<ShownPassage>();

	constructor() {
		setContext(KEY, () => this.passage);
		onMount(() => {
			// The server doesn't know this part of an address.
			if (this.allowed && location.hash === SEO_HASH) this.open = true;
			return () => markPassage(undefined);
		});
	}

	toggle = () => {
		if (this.open) this.close();
		else this.open = true;
	};

	close = () => {
		this.open = false;
		this.passage = undefined;
		markPassage(undefined);
	};

	/** Makes room for the form on small screens, where the panel takes its place. */
	uncoverForm = () => {
		if (!matchMedia('(width >= 64rem)').matches) this.open = false;
	};

	/** Leads to a passage in the form. `found` says whether the form has it. */
	async show(text: string, found: boolean, getForm: () => HTMLElement | undefined): Promise<void> {
		const passage = { text };
		this.passage = passage;
		if (!found) {
			markPassage(undefined);
			toast.info(m.this_text_isnt_edited_here(), {
				description: m.it_comes_from_somewhere_else_such_as()
			});
			return;
		}
		this.uncoverForm();
		for (let tries = 0; tries < TRIES && this.passage === passage; tries++) {
			await tick();
			const form = getForm();
			if (form && showPassage(form, text)) return;
			await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
		}
	}
}
