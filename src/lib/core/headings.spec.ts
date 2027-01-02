import { describe, expect, it } from 'vitest';
import { findHeadingProblems, findHeadings } from './headings.js';

describe('findHeadingProblems', () => {
	it('accepts one H1 with levels in order', () => {
		const html = '<h1>A</h1><h2>B</h2><h3>C</h3><h2>D</h2><h3>E</h3>';
		expect(findHeadingProblems(findHeadings(html))).toEqual([]);
	});

	it('finds a missing H1, and several of them', () => {
		expect(findHeadingProblems(findHeadings('<h2>A</h2>'))).toEqual(['No main heading (H1)']);
		expect(findHeadingProblems(findHeadings('<h1>A</h1><h1></h1>'))).toEqual([
			'2 main headings (H1): “A”, one without text'
		]);
	});

	it('finds levels that are skipped, but not in the header and footer', () => {
		const html = `<header><h1>Site</h1></header>
			<main class="a"><h2>A</h2><h4>B</h4><h2>C</h2></main>
			<footer><h5>Links</h5></footer>`;
		expect(findHeadingProblems(findHeadings(html))).toEqual([
			'Headings that skip a level: “B” (H4 after H2)'
		]);
	});

	it('reads what visitors see', () => {
		const html = `<!-- <h1>No</h1> --><script>"<h1>No</h1>"</script>
			<h1 class="[&>svg]:size-4" title='>'><!--[--><b class="a>b">Salt</b> &amp;
			 pepper &lt;3</h1><header>Not one</header><h1>B</h1>`;
		expect(findHeadingProblems(findHeadings(html))).toEqual([
			'2 main headings (H1): “Salt & pepper <3”, “B”'
		]);
	});
});
