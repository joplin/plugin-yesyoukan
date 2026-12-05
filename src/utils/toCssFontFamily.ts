// Converts the value of a font setting, as entered by the user, to a value for the CSS `font-family`
// property. The value is usually a single font name, which is quoted so that any name is valid (for
// example "Source Code Pro 2", which is not valid unquoted because of the number). A list of fonts
// is used as it is. Returns an empty string if no font is set.
export default (fontFamily:string|null) => {
	// Remove the characters that could break the stylesheet
	const value = (fontFamily || '').replace(/[{};<>\\]/g, '').trim();
	if (!value) return '';
	if (value.includes(',') || value.includes('"') || value.includes('\'')) return value;
	return `"${value}"`;
}
