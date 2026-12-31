/** What the keys of images end in: their width, the size of an icon, or what is made for shared links. Other files can't have these. */
const IMAGE_NAME = /^(?:\d{1,5}\.webp|icon-\d+\.png|share\.jpg)$/;

/** A file's name, made safe for addresses and every storage. Keeps the extension. */
export function toKeyName(fileName: string): string {
	const dot = fileName.lastIndexOf('.');
	const extension = dot > 0 ? clean(fileName.slice(dot + 1)).slice(0, 20) : '';
	const base = clean(dot > 0 ? fileName.slice(0, dot) : fileName).slice(0, 100) || 'file';
	const name = extension ? `${base}.${extension}` : base;

	return IMAGE_NAME.test(name) ? `file-${name}` : name;
}

function clean(text: string): string {
	return text
		.replace(/ł/g, 'l')
		.replace(/Ł/g, 'L')
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.replace(/[^a-zA-Z0-9_]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** Makes browsers download a file, with the name it was uploaded with. */
export function toAttachment(fileName: string): string {
	const encoded = encodeURIComponent(fileName.toWellFormed()).replace(
		/['()*]/g,
		(character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
	);
	return `attachment; filename="${toKeyName(fileName)}"; filename*=UTF-8''${encoded}`;
}

/** The type the browser gave, if it looks like one. */
export function toContentType(type: string): string {
	return /^[a-z]+\/[a-z0-9.+-]+$/i.test(type) ? type.toLowerCase() : 'application/octet-stream';
}
