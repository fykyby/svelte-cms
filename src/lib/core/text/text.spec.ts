import { describe, expect, it } from 'vitest';
import { NO_FOCUS, type SearchFocus } from '../search-focus.js';
import { english, getSyllables } from './english.js';
import { describeFinding } from './findings.js';
import { findLanguage } from './language.js';
import { readPageText } from './page-text.js';
import { describeMissing, findPhraseProblems, findPlacements, getPhraseKey } from './phrases.js';
import { findReadabilityProblems } from './readability.js';

const repeat = (text: string, times: number) => Array(times).fill(text).join(' ');
const checkReading = (html: string) =>
	findReadabilityProblems(readPageText(html), english).map(({ text }) => text);

describe('findLanguage', () => {
	it('knows the languages with rules', () => {
		expect(findLanguage()).toBe(english);
		expect(findLanguage('en-GB')).toBe(english);
		expect(findLanguage('pl')).toBeUndefined();
		expect(findLanguage('constructor')).toBeUndefined();
	});
});

describe('english', () => {
	it('splits sentences, but not after abbreviations', () => {
		expect(
			english.splitSentences(
				'Ask Dr. Smith, e.g. on Monday. Is J. Doe in? So am I. Good 3.5 times!'
			)
		).toEqual(['Ask Dr. Smith, e.g. on Monday.', 'Is J. Doe in?', 'So am I.', 'Good 3.5 times!']);
	});

	it('gives the forms of a word the same stem', () => {
		for (const forms of [
			['cake', 'cakes', "cake's", 'Cakes'],
			['bake', 'bakes', 'baking', 'baked'],
			['run', 'runs', 'running'],
			['bakery', 'bakeries'],
			['box', 'boxes'],
			['company', 'companies', "companies'"],
			['book', 'booking', 'booked']
		]) {
			expect(new Set(forms.map(english.toStem)).size, forms.join()).toBe(1);
		}
		const others = ['need', 'string', 'bus', 'glass', 'analysis', 'king', 'speed'];
		expect(others.map(english.toStem)).toEqual(others);
	});

	it('knows what is hard to read', () => {
		const easy = 'The cat sat on the mat. It was warm there, so it slept all day.';
		const hard =
			'Organizational interoperability necessitates comprehensive administrative standardization.';
		expect(getSyllables(easy)).toBeLessThan(1.3);
		expect(english.isHard(easy)).toBe(false);
		expect(english.isHard(hard)).toBe(true);
		expect(getSyllables('')).toBe(0);
	});
});

describe('readPageText', () => {
	it('reads what is in the main part, in its order', () => {
		const html = `<header>Site</header><main class="[&>p]:x"><nav>Home</nav>
			<h1>A <b>big</b>ger title</h1><!-- no --><div>Loose<p>One<br>two &amp; three</p>after</div>
			<img alt="A &quot;cat&quot;"><img alt="" src="/x"><ul><li><p>First</p></li></ul>
			<svg><path d="M0"/><title>Icon</title></svg><button>Go</button>
			<table><tbody><tr><td>Cell</td></tr></tbody></table></main><footer>Bye</footer>`;
		expect(readPageText(html)).toEqual({
			parts: [
				{ kind: 'heading', text: 'A bigger title' },
				{ kind: 'text', text: 'Loose' },
				{ kind: 'text', text: 'One two & three' },
				{ kind: 'text', text: 'after' },
				{ kind: 'media' },
				{ kind: 'media' },
				{ kind: 'media' },
				{ kind: 'item', text: 'First' },
				{ kind: 'media' },
				{ kind: 'cell', text: 'Cell' }
			],
			alts: ['A "cat"']
		});
	});

	it('leaves out what is hidden, but not by the name of a class', () => {
		const html = `<p hidden>A</p><p aria-hidden="true">B<b>b</b></p><p class="x hidden md:block">C</p>
			<div data-cms-ignore=""><p>D</p></div><p data-hidden="true">E</p>`;
		expect(readPageText(html).parts).toEqual([
			{ kind: 'text', text: 'C' },
			{ kind: 'text', text: 'E' }
		]);
	});
});

describe('findReadabilityProblems', () => {
	it('has nothing to say about a short, plain text', () => {
		expect(checkReading('<h1>Hi</h1><p>We bake bread. It is good, warm and fresh.</p>')).toEqual(
			[]
		);
		expect(checkReading('')).toEqual([]);
	});

	it('finds long sentences and paragraphs', () => {
		const long = `Word ${repeat('word', 25)}.`;
		expect(checkReading(`<p>${repeat('word', 25)}.</p>`)).toEqual([]);
		const [finding] = findReadabilityProblems(readPageText(`<p>Short. ${long}</p>`), english);
		expect(finding).toEqual({ text: '1 sentence with more than 25 words', excerpts: [long] });
		expect(finding && describeFinding(finding)).toMatch(/words: “Word .* …”$/);
		expect(checkReading(`<p>${repeat('We bake good bread.', 38)}</p>`)).toEqual([
			'1 paragraph with more than 150 words'
		]);
	});

	it('finds passages with many long words', () => {
		const hard = repeat('Organizational interoperability necessitates standardization.', 8);
		expect(checkReading(`<p>${hard}</p>`)).toEqual([
			'1 passage with many long words. Simpler ones are easier to read'
		]);
	});

	it('finds long sections, by their heading', () => {
		const text = `<p>${repeat('We bake good bread.', 26)}</p>`;
		const [finding, ...rest] = findReadabilityProblems(
			readPageText(`<h2>Long</h2>${text}${text}${text}<h2>Short</h2>${text}`),
			english
		);
		expect(finding?.text).toContain('1 section with more than 300 words');
		expect(finding?.excerpts).toEqual(['Long']);
		expect(rest).toEqual([]);
	});

	it('says where a list, table or image may help', () => {
		const text = `<h2>A</h2><p>${repeat('We bake good bread.', 30)}</p>`;
		expect(checkReading(repeat(text, 5))).toEqual([
			expect.stringContaining('without a list, table or image')
		]);
		expect(checkReading(repeat(text, 3) + '<img alt="">' + repeat(text, 2))).toEqual([]);
		expect(
			checkReading('<p>We sell bread, cakes, rolls, small pies and tarts, and tea.</p>')
		).toEqual(['1 sentence that could be a list']);
	});
});

const focus = (values: Partial<SearchFocus>): SearchFocus => ({ ...NO_FOCUS, ...values });
const HEAD = { title: 'Our bakery', description: '', path: '/' };

describe('findPlacements', () => {
	const read = (html: string, head: Partial<typeof HEAD>, phrase = 'wedding cakes') =>
		findPlacements(readPageText(html), { ...HEAD, ...head }, focus({ phrase }), english);

	it('finds the phrase in other forms and orders', () => {
		const placements = read(
			'<h1>Cakes for a wedding</h1><p>We make a cake for every wedding.</p><img alt="A cake">',
			{ title: 'Wedding cake shop', path: '/our-cakes/for-weddings' }
		);
		expect(placements.filter(({ found }) => found).map(({ place }) => place)).toEqual([
			'title',
			'address',
			'headings',
			'start of the text'
		]);
		expect(describeMissing('wedding cakes', placements)).toBe(
			"“wedding cakes” isn't in the description"
		);
	});

	it('needs the words to be close together in a text', () => {
		const html = '<p>A wedding is a long day, and at the very end of it there is cake.</p>';
		const placements = read(html, {});
		expect(describeMissing('wedding cakes', placements)).toBe(
			"“wedding cakes” isn't in the title, description, headings or start of the text"
		);
	});

	it('is empty without a phrase', () => {
		expect(read('<p>Text</p>', {}, '')).toEqual([]);
		expect(read('<p>Text</p>', {}, '?')).toEqual([]);
		// Fillers count if there is nothing else.
		expect(read('<p>Text</p>', { title: 'How to be' }, 'how to')[0]?.found).toBe(true);
	});
});

describe('findPhraseProblems', () => {
	const check = (html: string, values: Partial<SearchFocus>, head: Partial<typeof HEAD> = {}) =>
		findPhraseProblems(readPageText(html), { ...HEAD, ...head }, focus(values), english);
	const texts = (...args: Parameters<typeof check>) => check(...args).map(({ text }) => text);
	const filler = `<p>${repeat('We bake good bread every day.', 60)}</p>`;

	it('says nothing without a focus', () => {
		expect(check('<p>Short</p>', {})).toEqual([]);
	});

	it('expects as much text as people need', () => {
		expect(texts('<p>Just a few words</p>', { phrase: 'words' })[0]).toContain('Only 4 words.');
		expect(texts('<p>Just a few words</p>', { phrase: 'words', intent: 'find' })).toEqual([]);
		const middle = `<p>${repeat('We bake good bread every day.', 30)}</p>`;
		expect(texts(middle, { intent: 'act' })).toEqual([]);
		expect(texts(middle, { intent: 'learn' })[0]).toContain('Only 180 words.');
	});

	it('finds phrases that are not used', () => {
		expect(
			texts(filler, { more: ['daily bread', 'bakery', 'rye'] }, { title: 'Bakeries' })
		).toEqual(['Not used yet: “daily bread”, “rye”']);
	});

	it('finds phrases that are repeated too often', () => {
		const stuffed = 'Cheap shoes are cheap shoes, so buy cheap shoes.';
		expect(check(filler + `<p>Hello. ${stuffed}</p>`, { phrase: 'cheap shoes' })).toEqual([
			{ text: '“cheap shoes” is repeated so often that it reads badly', excerpts: [stuffed] }
		]);
		const spread = Array.from({ length: 5 }, (_, n) => `<p>Shoe ${n} is here.</p>`).join('');
		expect(check(filler + spread, { phrase: 'shoes' })[0]?.excerpts).toHaveLength(5);
		const far = Array.from({ length: 5 }, () => `<p>A shoe.</p>${filler}`).join('');
		expect(check(far, { phrase: 'shoes' })).toEqual([]);
	});

	it('finds them in titles and alt texts too', () => {
		const images = '<img alt="Red shoes"><img alt="Shoes"><img alt="A shoe"><img alt="A cat">';
		expect(texts(filler + images, { phrase: 'shoes' }, { title: 'Shoes, shoe shop' })).toEqual([
			'The title has “shoes” more than once',
			'3 of 4 alt texts have “shoes”. They should say what each image shows'
		]);
	});
});

describe('getPhraseKey', () => {
	it('is the same for phrases that mean the same', () => {
		expect(getPhraseKey('Cakes for weddings', english)).toBe(getPhraseKey('wedding cake', english));
		expect(getPhraseKey('Tort weselny')).toBe(getPhraseKey('weselny tort'));
		expect(getPhraseKey('rye bread', english)).not.toBe(getPhraseKey('bread', english));
	});
});
