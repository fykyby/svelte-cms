import { select, text } from '#lib/index.ts';

/** The settings of blocks whose content always has the width of a text. */
export const textSection = {
	spaceAbove: select(['normal', 'small', 'none']),
	spaceBelow: select(['normal', 'small', 'none']),
	background: select(['normal', 'dark']),
	anchor: text({ label: 'Anchor, for links like #team' })
};

/** The settings that most blocks have, after those of their own. */
export const section = {
	...textSection,
	width: select(['normal', 'narrow', 'full'])
};

interface SectionSettings {
	spaceAbove: 'normal' | 'small' | 'none';
	spaceBelow: 'normal' | 'small' | 'none';
	background: 'normal' | 'dark';
	anchor: string;
	width?: 'normal' | 'narrow' | 'full';
}

const ABOVE = { normal: '', small: 'pt-(--section-y-compact)', none: 'pt-0' };
const BELOW = { normal: '', small: 'pb-(--section-y-compact)', none: 'pb-0' };
/** The kit's sections read their width from this token. */
const WIDTH = {
	normal: '',
	narrow: '[--container-max:var(--reading-width)]',
	full: '[--container-max:100%]'
};

/** Turns the settings into props for a section of the kit. `classes` win over the settings. */
export function sectionProps(settings: SectionSettings, ...classes: (string | false)[]) {
	const { spaceAbove, spaceBelow, background, anchor, width = 'normal' } = settings;
	/** Editors may type it like in a link, or with spaces. */
	const id = anchor.trim().replace(/^#/, '').replace(/\s+/g, '-') || undefined;

	return {
		id,
		// Links to the section stop below the sticky header.
		class: [id && 'scroll-mt-14', ABOVE[spaceAbove], BELOW[spaceBelow], WIDTH[width], ...classes]
			.filter(Boolean)
			.join(' '),
		tone: background === 'dark' ? ('inverted' as const) : ('default' as const)
	};
}
