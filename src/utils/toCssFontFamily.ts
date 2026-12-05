// CSS generic font families, which must not be quoted, otherwise they are taken as font names
const genericFamilies = [
	'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif',
	'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong',
];

// Converts the value of a font setting, as entered by the user, to a value for the CSS `font-family`
// property. The value is usually a single font name, which is quoted so that any name is valid (for
// example "Source Code Pro 2", which is not valid unquoted because of the number). Generic families
// and lists of fonts are used as they are. Returns an empty string if no font is set.
export default (fontFamily:string|null) => {
	// Remove the characters that could break the stylesheet, including "/*", which would start a
	// comment
	const value = (fontFamily || '').replace(/[{};<>\\/*]/g, '').trim();
	if (!value) return '';
	if (genericFamilies.includes(value.toLowerCase())) return value;
	if (value.includes(',') || value.includes('"') || value.includes('\'')) return value;
	return `"${value}"`;
}
