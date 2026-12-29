import { array, bool, date, defineBlock, number, text, time } from '#lib/index.ts';
import { textSection } from '../section.ts';

export const event = defineBlock({
	name: 'event',
	label: 'Event',
	fields: {
		title: text({ required: true }),
		date: date({ required: true }),
		online: bool({ label: 'Takes place online' }),
		price: number({ label: 'Price in euros' }),
		program: array(
			{ time: time({ required: true }), title: text({ required: true }) },
			{ min: 1, max: 3 }
		)
	},
	settings: textSection
});
