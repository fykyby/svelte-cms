import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectUnitDatabase } from '../../../../e2e/unit-database.js';
import { defineConfig } from '../../core/config.js';
import { defineCollection } from '../../core/definitions.js';
import { date, number, select, text } from '../../core/fields.js';
import { relation } from '../../core/relations.js';
import { items as itemsTable, user } from '../db/schema.js';
import { createAppItemService } from './app-items.js';
import { createItemService } from './items.js';
import { createSearchFocusService } from './search-focus.js';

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
const notes = defineCollection({
	name: 'notes',
	label: 'Notes',
	itemLabel: 'Note',
	private: true,
	fields: {
		title: text({ required: true }),
		place: relation(places, { unique: true }),
		parent: relation('self')
	}
});
const orders = defineCollection({
	name: 'orders',
	label: 'Orders',
	itemLabel: 'Order',
	private: true,
	readOnly: true,
	fields: { title: text({ required: true }), place: relation(places) }
});
const config = defineConfig({
	blocks: [],
	layouts: [],
	collections: [places, events, notes, orders]
});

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
beforeEach(async () => {
	await connection.db.delete(itemsTable);
	await connection.db.delete(user);
});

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

describe('dates', () => {
	const old = new Date('2026-01-01T00:00:00Z');
	const setDates = (id: string, publishedChangedAt: Date | null = old) =>
		connection.db
			.update(itemsTable)
			.set({ createdAt: old, updatedAt: old, publishedAt: old, publishedChangedAt })
			.where(eq(itemsTable.id, id));
	const updatedAt = async (id: string, version: 'draft' | 'published' = 'published') =>
		(await app.get(events, id, { version }))?.updatedAt;

	it('only change for visitors when what they see does', async () => {
		const { id } = await app.create(events, { title: 'Hello' }, publish);
		await setDates(id);

		await admin.saveDraft(id, { title: 'Again' });
		await admin.move(id, 'moved');
		expect(await updatedAt(id)).toEqual(old);
		expect((await updatedAt(id, 'draft'))?.getTime()).toBeGreaterThan(old.getTime());
		const draft = await admin.getDraft(id);
		expect(draft?.liveUpdatedAt).toEqual(old);
		expect(draft?.updatedAt.getTime()).toBeGreaterThan(old.getTime());

		await admin.publish(id);
		expect((await updatedAt(id))?.getTime()).toBeGreaterThan(old.getTime());
		expect((await app.get(events, id))?.createdAt).toEqual(old);
		await admin.unpublish(id);
		expect((await admin.getDraft(id))?.liveUpdatedAt).toBeNull();
	});

	it('are at least when it went live, for items from before that was saved', async () => {
		const { id } = await app.create(events, { title: 'Hello' }, publish);
		await setDates(id, null);
		await admin.saveDraft(id, { title: 'Again' });
		expect(await updatedAt(id)).toEqual(old);
	});

	it('stay when only the search phrases change', async () => {
		const { id } = await app.create(events, { title: 'Hello' });
		await setDates(id);
		const focus = { phrase: 'hello', more: [], intent: '' as const };
		await createSearchFocusService(connection.db).save({ kind: 'item', id }, focus);
		expect((await admin.getDraft(id))?.updatedAt).toEqual(old);
	});

	it('can be sorted by', async () => {
		const first = await app.create(events, { title: 'First' }, publish);
		const second = await app.create(events, { title: 'Second' }, publish);
		await setDates(first.id);
		const titles = async (options: Parameters<typeof app.list<typeof events.fields>>[1]) =>
			(await app.list(events, options)).items.map(({ title }) => title);

		// A draft doesn't bring an item to the top, but publishing it does.
		await admin.saveDraft(first.id, { title: 'First' });
		expect(await titles({ orderBy: 'updatedAt' })).toEqual(['Second', 'First']);
		await admin.publish(first.id);
		expect(await titles({ orderBy: 'updatedAt' })).toEqual(['First', 'Second']);
		expect(await titles({})).toEqual(['Second', 'First']);
		expect(await titles({ orderBy: 'createdAt', order: 'asc' })).toEqual(['First', 'Second']);

		const list = { search: '', page: 1, filters: {}, columns: [], order: 'newest' as const };
		const { items } = await admin.list('events', { ...list, sort: 'updated' });
		expect(items.map(({ id }) => id)).toEqual([second.id, first.id]);
	});
});

describe('private collections', () => {
	it('have one version, which has no mistakes and never goes live', async () => {
		await expect(app.create(notes, {})).rejects.toThrow('This field is required');
		const { id, slug } = await app.create(notes, { title: 'Hello' });
		expect(slug).toMatch(/^\w{8}$/);
		expect(await app.get(notes, id)).toMatchObject({ title: 'Hello', publishedAt: undefined });
		expect((await app.list(notes)).total).toBe(1);

		await expect(app.publish(notes, id)).rejects.toThrow('Notes are private');
		await expect(app.create(notes, { title: 'Live' }, publish)).rejects.toThrow('are private');
		await expect(admin.publish(id)).rejects.toThrow('are private');
		await expect(admin.saveDraft(id, { title: '' })).rejects.toThrow('This field is required');
		expect((await app.list(notes)).total).toBe(1);
	});

	it('point to other private items, but only to live ones of a public collection', async () => {
		const { id: place } = await app.create(places, { name: 'Hall' });
		const { id: parent } = await app.create(notes, { title: 'Parent' });
		const { id } = await app.create(notes, { title: 'Child', place, parent });
		expect(await app.get(notes, id)).toMatchObject({
			place: undefined,
			parent: expect.objectContaining({ title: 'Parent' }) as unknown
		});
		await app.publish(places, place);
		expect((await app.get(notes, id))?.place).toMatchObject({ name: 'Hall' });

		await expect(app.update(notes, parent, { place })).rejects.toThrow('already has this place');
	});

	it('can be read-only for editors, but not for the app', async () => {
		const { id: place } = await app.create(places, { name: 'Hall' });
		const { id } = await app.create(orders, { title: 'First' });
		expect(await app.update(orders, id, { title: 'Second' })).toBe(true);

		const refused = 'Orders can only be viewed or deleted';
		const slug = 'new';
		await expect(admin.saveDraft(id, { title: 'Third' })).rejects.toThrow(refused);
		await expect(admin.move(id, slug)).rejects.toThrow(refused);
		await expect(admin.duplicate(id, { slug, title: 'Copy' })).rejects.toThrow(refused);
		await expect(admin.create({ collection: 'orders', slug, title: 'X' })).rejects.toThrow(refused);
		const changes = { add: [id], remove: [], live: false };
		const relation = { id: place, collection: 'orders', path: 'place', changes };
		await expect(admin.relate(relation)).rejects.toThrow(refused);
		expect((await app.list(orders)).items).toMatchObject([{ title: 'Second', place: undefined }]);

		await admin.delete(id);
		expect((await app.list(orders)).total).toBe(0);
		// Nobody could publish the items of a public one.
		expect(() =>
			defineCollection({ name: 'open', label: 'Open', readOnly: true, fields: {} })
		).toThrow('only a private one can be `readOnly`');
	});

	it('belong to users, who only get their own', async () => {
		await connection.db
			.insert(user)
			.values(
				['ada', 'eve'].map((id) => ({ id, name: id, email: `${id}@example.test`, role: 'editor' }))
			);
		const { id } = await app.create(notes, { title: 'Of Ada' }, { owner: 'ada' });
		await app.create(notes, { title: 'Of nobody' });

		expect((await app.list(notes, { owner: 'ada' })).items).toMatchObject([
			{ title: 'Of Ada', owner: 'ada' }
		]);
		const eve = { owner: 'eve' };
		expect((await app.list(notes, eve)).total).toBe(0);
		expect(await app.get(notes, id, eve)).toBeUndefined();
		expect(await app.update(notes, id, { title: 'X' }, eve)).toBe(false);
		expect(await app.delete(notes, id, eve)).toBe(false);
		expect((await admin.getDraft(id))?.owner).toEqual({ name: 'ada', email: 'ada@example.test' });

		// Such as when nobody is logged in: that must not mean everyone's.
		await expect(app.list(notes, { owner: undefined })).rejects.toThrow('id of a user');
		await expect(app.get(notes, id, { owner: undefined })).rejects.toThrow('id of a user');
		await expect(app.delete(notes, id, { owner: '' })).rejects.toThrow('id of a user');

		await connection.db.delete(user);
		expect((await app.get(notes, id))?.owner).toBeUndefined();
	});
});
