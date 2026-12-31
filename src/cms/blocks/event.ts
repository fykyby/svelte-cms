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
	settings: textSection,
	structuredData: ({ title, date, online, price }, { url }) => ({
		'@type': 'Event',
		name: title,
		startDate: date,
		eventAttendanceMode: `https://schema.org/${online ? 'Online' : 'Offline'}EventAttendanceMode`,
		offers: price === undefined ? undefined : { '@type': 'Offer', price, priceCurrency: 'EUR', url }
	})
});
