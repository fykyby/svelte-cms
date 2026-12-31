import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { defineConfig } from '../../core/config.js';
import { defineCollection } from '../../core/definitions.js';
import { date, number, select, text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import { items as itemsTable } from '../db/schema.js';
import { createAppItemService } from './app-items.js';
import { createItemService } from './items.js';

const places = defineCollection({
	name: 'places',
	label: 'Places',
	itemLabel: 'Place',
	fields: { name: text({ required: true }) }
});
const events = defineCollection({
	name: 'events',
	label: 'Events',
	itemLabel: 'Event',
	fields: {
		title: text({ required: true }),
		kind: select(['talk', 'party']),
		seats: number(),
		day: date(),
		place: relation(places, { unique: true })
	}
});
const config = defineConfig({ blocks: [], layouts: [], collections: [places, events] });

const MISSING = '7b7bd4b4-7dd0-4c5e-9d5e-0a8d7f3b1c11';

let connection: Awaited<ReturnType<typeof connectUnitDatabase>>;
let admin: ReturnType<typeof createItemService>;
let app: ReturnType<typeof createAppItemService>;

beforeAll(async () => {
	connection = await connectUnitDatabase('app_items');
	admin = createItemService(connection.db, config);
	const media = { getFiles: () => Promise.resolve(new Map()) };
	app = createAppItemService(connection.db, config, media, admin);
}, 30_000);
afterAll(() => connection?.close());
beforeEach(() => connection.db.delete(itemsTable));

const publish = { publish: true };

describe('creating', () => {
	it('adds a draft that visitors cannot see, or a live item', async () => {
		const { id, slug } = await app.create(events, { title: 'Zażółć!' });
		expect(slug).toBe('zazolc');
		expect(await app.get(events, id)).toBeUndefined();
		expect(await app.get(events, id, { version: 'draft' })).toMatchObject({
			title: 'Zażółć!',
			kind: 'talk',
			seats: undefined,
			status: 'draft',
			publishedAt: undefined
		});

		const live = await app.create(events, { title: 'Live', seats: 3 }, publish);
		const item = await app.get(events, { slug: 'live' });
		expect(item).toMatchObject({ id: live.id, seats: 3, status: 'published' });
		expect(item?.publishedAt).toBeInstanceOf(Date);
		expect(item?.createdAt).toBeInstanceOf(Date);
	});

	it('finds another slug, unless one was asked for', async () => {
		await app.create(events, { title: 'Hello' });
		expect((await app.create(events, { title: 'Hello' })).slug).toMatch(/^hello-\w{8}$/);
		expect((await app.create(events, { title: '???' })).slug).toMatch(/^\w{8}$/);
		await expect(app.create(events, { title: 'Hello' }, { slug: 'hello' })).rejects.toThrow(
			'There is already an item at "hello"'
		);
		await expect(app.create(events, { title: 'Hello' }, { slug: '_a' })).rejects.toThrow();
	});

	it('refuses mistakes instead of leaving them out, and then adds nothing', async () => {
		await expect(app.create(events, { seats: '3' } as never)).rejects.toThrow('seats: ');
		await expect(app.create(events, { role: 'admin' } as never)).rejects.toThrow(
			'role: there is no such field'
		);
		await expect(app.create(events, { day: '2026-02-30' })).rejects.toThrow('day: ');
		await expect(app.create(events, {}, publish)).rejects.toThrow('This field is required');

		const { id: place } = await app.create(places, { name: 'Hall' }, publish);
		await app.create(events, { title: 'First', place }, publish);
		await expect(app.create(events, { title: 'Second', place }, publish)).rejects.toThrow(
			'already has this place'
		);
		expect((await app.list(events, { version: 'draft' })).total).toBe(1);
	});
});

describe('changing', () => {
	it('leaves what an editor has not published yet alone', async () => {
		const { id } = await app.create(events, { title: 'Old', seats: 1 }, publish);
		await admin.saveDraft(id, { title: 'Not finished', seats: 1 });
		const before = (await admin.getDraft(id))?.revision ?? 0;

		expect(await app.update(events, id, { seats: 2 })).toBe(true);
		expect(await app.get(events, id)).toMatchObject({ title: 'Old', seats: 1 });
		expect(await app.update(events, id, { seats: 3 }, { live: true })).toBe(true);
		expect(await app.get(events, id)).toMatchObject({ title: 'Old', seats: 3, status: 'changed' });

		const draft = await admin.getDraft(id);
		expect(draft?.data).toMatchObject({ title: 'Not finished', seats: 3 });
		// Whoever has it open can't overwrite the change.
		expect(draft?.revision).toBe(before + 2);
		expect(await admin.saveDraft(id, { title: 'Mine' }, before)).toHaveProperty('newer');
	});

	it('does not make a draft live, and checks relations', async () => {
		const { id } = await app.create(events, { title: 'Draft' });
		await app.update(events, id, { seats: 5 }, { live: true });
		expect(await app.get(events, id)).toBeUndefined();

		const { id: place } = await app.create(places, { name: 'Hall' }, publish);
		await app.create(events, { title: 'First', place }, publish);
		await app.publish(events, id);
		await expect(app.update(events, id, { place }, { live: true })).rejects.toThrow(
			'already has this place'
		);
		await expect(app.update(events, id, { title: '' })).rejects.toThrow('This field is required');
	});

	it('only finds items of the same collection', async () => {
		const { id } = await app.create(places, { name: 'Hall' }, publish);
		for (const wrong of [id, MISSING, 'nonsense']) {
			expect(await app.get(events, wrong)).toBeUndefined();
			expect(await app.update(events, wrong, { title: 'X' })).toBe(false);
			expect(await app.publish(events, wrong)).toBe(false);
			expect(await app.unpublish(events, wrong)).toBe(false);
			expect(await app.move(events, wrong, 'x')).toBe(false);
			expect(await app.delete(events, wrong)).toBe(false);
		}
		expect(await app.get(places, id)).toMatchObject({ name: 'Hall', slug: 'hall' });

		expect(await app.move(places, id, 'big-hall')).toBe(true);
		expect(await app.get(places, { slug: 'big-hall' })).toMatchObject({ id });
		expect(await app.unpublish(places, id)).toBe(true);
		expect(await app.get(places, id)).toBeUndefined();
		expect(await app.delete(places, id)).toBe(true);
		expect(await app.get(places, id, { version: 'draft' })).toBeUndefined();
	});
});

describe('lists', () => {
	it('filters, searches, sorts and has pages', async () => {
		const { id: place } = await app.create(places, { name: 'Hall' }, publish);
		await app.create(events, { title: 'B', seats: 2, kind: 'party', place }, publish);
		await app.create(events, { title: 'A', seats: 1 }, publish);
		await app.create(events, { title: 'C', seats: 3, day: '2026-05-01' }, publish);
		await app.create(events, { title: 'Draft' });
		const titles = async (options: Parameters<typeof app.list<typeof events.fields>>[1]) =>
			(await app.list(events, options)).items.map(({ title }) => title);

		expect(await titles({ orderBy: 'title', order: 'asc' })).toEqual(['A', 'B', 'C']);
		expect(await titles({ orderBy: 'seats' })).toEqual(['C', 'B', 'A']);
		expect(await titles({ version: 'draft', search: { text: 'dra', fields: ['title'] } })).toEqual([
			'Draft'
		]);
		expect(await titles({ filters: [{ field: 'kind', is: 'is', value: 'party' }] })).toEqual(['B']);
		expect(await titles({ filters: [{ field: 'place', is: 'is', value: place }] })).toEqual(['B']);

		const second = await app.list(events, { orderBy: 'title', order: 'asc', perPage: 2, page: 2 });
		expect(second).toMatchObject({ total: 3, page: 2, pageCount: 2 });
		expect(second.items[0]?.title).toBe('C');
		expect(await titles({ page: Number.NaN, perPage: 1, orderBy: 'title' })).toEqual(['C']);
		expect((await app.list(events, { orderBy: 'seats', order: 'asc' })).items[1]?.place).toEqual(
			expect.objectContaining({ name: 'Hall' })
		);
	});

	it('refuses a filter that does not work, which would show too much', async () => {
		for (const filter of [
			{ field: 'nothing', is: 'is', value: 'x' },
			{ field: 'kind', is: 'is', value: 'meeting' },
			{ field: 'place', is: 'is', value: '' },
			{ field: 'place', is: 'is' }
		] as const) {
			await expect(app.list(events, { filters: [filter] })).rejects.toThrow("can't be filtered");
		}
		await expect(app.list(events, { orderBy: 'nothing' as never })).rejects.toThrow('no field');
	});
});
