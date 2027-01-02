import { m } from '../../paraglide/messages.js';
import { ContentError } from '../../core/content.js';
import { SHARE_IMAGE } from '../../core/media.js';

const WIDTHS = [320, 640, 960, 1280, 1920, 2560];
/** WebP can't be higher than 16383 pixels. This also keeps very long screenshots small. */
const MAX_HEIGHT = 5120;
const MAX_PIXELS = 100_000_000;
const QUALITY = 80;

/** What `sharp` calls the types that can be uploaded. AVIF is a kind of HEIF. */
const FORMATS = new Set(['jpeg', 'png', 'webp', 'heif', 'tiff']);

export interface ConvertedImage {
	/** Of the largest size. */
	width: number;
	height: number;
	/** From small to large. Images are never enlarged, so small ones have fewer sizes. */
	sizes: { width: number; file: Uint8Array<ArrayBuffer> }[];
}

/**
 * Turns an image into WebP files of several widths. Metadata is left out, as photos often contain
 * the place where they were taken.
 */
export async function convertImage(original: Uint8Array): Promise<ConvertedImage> {
	// Loaded when it is needed: it is large, and most requests only read pages.
	const { default: sharp } = await import('sharp');

	try {
		const source = sharp(original, { limitInputPixels: MAX_PIXELS });
		const { format } = await source.metadata();
		if (!FORMATS.has(format)) throw new ContentError(m.use_a_jpeg_png_webp_avif_or());

		// Every size is made from the same pixels, so the original is only decoded once.
		const { data, info } = await source
			.autoOrient()
			.resize({ width: WIDTHS.at(-1), height: MAX_HEIGHT, fit: 'inside', withoutEnlargement: true })
			.toColourspace('srgb')
			.raw()
			.toBuffer({ resolveWithObject: true });

		const { width, height, channels } = info;
		const sizes: ConvertedImage['sizes'] = [];
		for (const size of pickWidths(width)) {
			const file = await sharp(data, { raw: { width, height, channels } })
				.resize({ width: size })
				.webp({ quality: QUALITY })
				.toBuffer();
			sizes.push({ width: size, file: new Uint8Array(file) });
		}

		return { width, height, sizes };
	} catch (error) {
		if (error instanceof ContentError) throw error;
		// `sharp` only has messages, such as "Input buffer contains unsupported image format".
		if (error instanceof Error && error.message.includes('pixel limit')) {
			throw new ContentError(m.use_an_image_of_up_to_100(), { cause: error });
		}
		throw new ContentError(m.this_file_could_not_be_read_as(), { cause: error });
	}
}

/** The image's own width, and the standard ones that are clearly smaller. */
export function pickWidths(width: number): number[] {
	return [...WIDTHS.filter((standard) => standard < width * 0.9), width];
}

/**
 * Makes a square PNG for the icon of the site. Images that aren't square get an empty border, which
 * is white if it has to be `opaque`.
 */
export async function convertIcon(
	image: Uint8Array,
	{ size, opaque }: { size: number; opaque: boolean }
): Promise<Uint8Array<ArrayBuffer>> {
	const { default: sharp } = await import('sharp');
	const icon = sharp(image).resize(size, size, {
		fit: 'contain',
		// `flatten` comes before the border is added, wherever it is called.
		background: { r: 255, g: 255, b: 255, alpha: opaque ? 1 : 0 }
	});
	if (opaque) icon.flatten({ background: '#ffffff' });
	return new Uint8Array(await icon.png().toBuffer());
}

/** Makes the image for shared links. What doesn't fit is cut off, and transparent parts are white. */
export async function convertShareImage(image: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
	const { default: sharp } = await import('sharp');
	const { width, height } = SHARE_IMAGE;
	const file = await sharp(image)
		.resize(width, height, { fit: 'cover' })
		.flatten({ background: '#ffffff' })
		.jpeg({ quality: QUALITY })
		.toBuffer();
	return new Uint8Array(file);
}
