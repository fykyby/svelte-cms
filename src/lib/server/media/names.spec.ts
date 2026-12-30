import { describe, expect, it } from 'vitest';
import { toAttachment, toContentType, toKeyName } from './names.js';

describe('toKeyName', () => {
	it.each([
		['report.pdf', 'report.pdf'],
		['Cennik żółty (2026) ŁÓDŹ.PDF', 'Cennik-zolty-2026-LODZ.PDF'],
		['archive.tar.gz', 'archive-tar.gz'],
		['../../.env', 'file.env'],
		['.env', 'env'],
		['a/b\\c.txt', 'a-b-c.txt'],
		['"\r\nx: y.txt', 'x-y.txt'],
		['文件.pdf', 'file.pdf'],
		['README', 'README'],
		['', 'file'],
		// These would look like a size of an image.
		['320.webp', 'file-320.webp'],
		['icon-32.png', 'file-icon-32.png']
	])('turns "%s" into "%s"', (name, key) => {
		expect(toKeyName(name)).toBe(key);
	});

	it('shortens long names', () => {
		expect(toKeyName(`${'a'.repeat(500)}.pdf`)).toBe(`${'a'.repeat(100)}.pdf`);
	});
});

describe('toAttachment', () => {
	it('keeps the original name, without letting it add anything', () => {
		expect(toAttachment(`żó"(1)'\r\n.pdf`)).toBe(
			`attachment; filename="zo-1.pdf"; filename*=UTF-8''%C5%BC%C3%B3%22%281%29%27%0D%0A.pdf`
		);
		expect(() => new Headers({ 'content-disposition': toAttachment('\ud800.pdf') })).not.toThrow();
	});
});

describe('toContentType', () => {
	it.each([
		['application/pdf', 'application/pdf'],
		['Application/vnd.ms-excel', 'application/vnd.ms-excel'],
		['', 'application/octet-stream'],
		['text/html; charset=x\r\ny: z', 'application/octet-stream']
	])('turns "%s" into "%s"', (type, safe) => {
		expect(toContentType(type)).toBe(safe);
	});
});
