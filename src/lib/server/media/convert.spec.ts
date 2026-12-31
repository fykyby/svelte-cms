import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ContentError } from '../../core/content.js';
import { convertIcon, convertImage, convertShareImage, pickWidths } from './convert.js';

const picture = (width: number, height: number) =>
	sharp({ create: { width, height, channels: 3, background: '#3366cc' } });

describe('pickWidths', () => {
	it.each([
		[100, [100]],
		[330, [330]],
		[1000, [320, 640, 1000]],
		[2560, [320, 640, 960, 1280, 1920, 2560]]
	])('gives an image of %i pixels the right sizes', (width, widths) => {
		expect(pickWidths(width)).toEqual(widths);
	});
});

describe('convertImage', () => {
	it('makes WebP files of every size, and none larger than 2560', async () => {
		const { width, height, sizes } = await convertImage(
			await picture(3000, 1500).jpeg().toBuffer()
		);

		expect([width, height]).toEqual([2560, 1280]);
		expect(sizes.map((size) => size.width)).toEqual([320, 640, 960, 1280, 1920, 2560]);
		for (const size of sizes) {
			const metadata = await sharp(size.file).metadata();
			expect(metadata).toMatchObject({ format: 'webp', width: size.width, height: size.width / 2 });
		}
	});

	it('turns photos upright and leaves out their metadata', async () => {
		const photo = await picture(400, 200)
			.withExif({ IFD0: { Copyright: 'Someone' } })
			.withMetadata({ orientation: 6 })
			.jpeg()
			.toBuffer();
		const { width, height, sizes } = await convertImage(photo);

		expect([width, height]).toEqual([200, 400]);
		const metadata = await sharp(sizes[0]?.file).metadata();
		expect(metadata.exif).toBeUndefined();
		expect(metadata.orientation).toBeUndefined();
	});

	it('keeps transparency', async () => {
		const image = sharp({
			create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
		});
		const { sizes } = await convertImage(await image.png().toBuffer());

		expect((await sharp(sizes[0]?.file).metadata()).hasAlpha).toBe(true);
	});

	it('reads AVIF', async () => {
		const { width } = await convertImage(await picture(64, 64).avif().toBuffer());
		expect(width).toBe(64);
	});

	it.each([
		['text', () => Buffer.from('not an image')],
		['an empty file', () => Buffer.alloc(0)],
		['a cut off file', async () => (await picture(900, 900).png().toBuffer()).subarray(0, 200)],
		['a GIF', () => picture(10, 10).gif().toBuffer()],
		[
			'an SVG',
			() => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"></svg>')
		]
	])('refuses %s', async (_, file) => {
		await expect(convertImage(await file())).rejects.toThrow(ContentError);
	});
});

describe('convertIcon', () => {
	/** The corner is empty, as the image isn't square. The middle has the image. */
	async function readIcon(opaque: boolean) {
		const wide = await picture(200, 100).webp({ lossless: true }).toBuffer();
		const icon = sharp(await convertIcon(wide, { size: 32, opaque }));
		const { data, info } = await icon
			.clone()
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
		const pixel = (x: number, y: number) => [
			...data.subarray((y * 32 + x) * 4, (y * 32 + x) * 4 + 4)
		];
		return {
			format: (await icon.metadata()).format,
			info,
			corner: pixel(0, 0),
			middle: pixel(16, 16)
		};
	}

	it('makes a square PNG without cutting anything off', async () => {
		const { format, info, corner, middle } = await readIcon(false);
		expect(format).toBe('png');
		expect([info.width, info.height]).toEqual([32, 32]);
		expect(corner[3]).toBe(0);
		expect(middle).toEqual([0x33, 0x66, 0xcc, 255]);
	});

	it('can fill the empty parts', async () => {
		expect((await readIcon(true)).corner).toEqual([255, 255, 255, 255]);
	});
});

describe('convertShareImage', () => {
	it('makes a JPEG of the right size, with white for transparent parts', async () => {
		const image = await sharp({
			create: { width: 100, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
		})
			.webp()
			.toBuffer();
		const share = sharp(await convertShareImage(image));

		expect(await share.metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
		expect([...(await share.raw().toBuffer()).subarray(0, 3)]).toEqual([255, 255, 255]);
	});
});
