import toCssFontFamily from './toCssFontFamily';

describe('toCssFontFamily', () => {

	test.each([
		[null, ''],
		['', ''],
		['  ', ''],
		['Inter', '"Inter"'],
		['Comic Sans MS', '"Comic Sans MS"'],
		['Source Code Pro 2', '"Source Code Pro 2"'],
		[' Inter ', '"Inter"'],
		// Lists and quoted names are kept as they are
		['Inter, sans-serif', 'Inter, sans-serif'],
		['"Comic Sans MS"', '"Comic Sans MS"'],
		['\'Comic Sans MS\', cursive', '\'Comic Sans MS\', cursive'],
		// Generic families are not quoted, since quoted they would be taken as font names
		['monospace', 'monospace'],
		['Serif', 'Serif'],
		['system-ui', 'system-ui'],
		// Characters that would break the stylesheet are removed
		['Inter} body { color: red', '"Inter body  color: red"'],
		['Inter;', '"Inter"'],
		['Inter /* comment', '"Inter  comment"'],
	])('should convert %j', (input, expected) => {
		expect(toCssFontFamily(input)).toBe(expected);
	});

});
