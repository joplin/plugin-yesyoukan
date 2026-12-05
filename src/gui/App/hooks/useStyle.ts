import { useMemo } from "react";
import { Colors, colorsToCss } from "../../../utils/colors";
import { cardMaxHeightBaseFontSize } from "../../../utils/types";
import toCssFontFamily from "../../../utils/toCssFontFamily";

interface Props {
	stackDynamicWidth: boolean;
	stackWidth: number;
	cardMaxHeight: number;
	cardFontFamily: string|null;
	backgroundColors: Colors;
	cssStrings: string[];
	fontScale: number;
}

export default (props:Props) => {
	// A more natural way to do this would be to set the `style` prop on the stack element. However
	// doing this interfers with Beautiful DND and makes the stacks no longer draggable. It seems to
	// be fine with CSS being set via stylesheet though, so we do that here.
	const appStyle = useMemo(() => {
		const styles:string[] = [];

		if (!props.stackDynamicWidth) {
			styles.push( `
				.stack {
					width: ${props.stackWidth}px;
					max-width: ${props.stackWidth}px;
				}
			`);
		} else {
			// By default, a flex item cannot be narrower than its content, so without `min-width: 0`
			// a card with wide content, such as a code block with a long line, would make all the
			// stacks wider than the window (see issue #99). Instead, the content scrolls within the
			// card.
			styles.push( `
				.stacks > .stacks-inner {
					min-width: 0;
				}

				.stack {
					min-width: 10px;
				}
			`);
		}

		// The height is scaled with the font size, so that the same amount of text fits whatever the
		// font size. Until the settings are loaded, the default height in main.css is used.
		if (typeof props.cardMaxHeight === 'number') {
			const maxHeight = props.cardMaxHeight > 0 ?
				`calc(var(--board-font-size) * ${props.cardMaxHeight / cardMaxHeightBaseFontSize})` :
				'none';
			styles.push(`
				.card {
					max-height: ${maxHeight};
				}
			`);
		}

		// The table cells are included because the note style, in `cssStrings`, sets their font
		const cardFontFamily = toCssFontFamily(props.cardFontFamily);
		if (cardFontFamily) {
			styles.push(`
				.card, .card td, .card th {
					font-family: ${cardFontFamily}, var(--joplin-font-family);
				}
			`);
		}

		if (props.fontScale !== 1) {
			styles.push(`
				.app {
					--board-font-scale: ${props.fontScale};
				}
			`);
		}

		styles.push(colorsToCss(props.backgroundColors, 'background', 'background-color'));

		styles.push(props.cssStrings.join('\n'));

		return styles.join('\n\n');
	}, [props.stackDynamicWidth, props.stackWidth, props.cardMaxHeight, props.cardFontFamily, props.backgroundColors, props.cssStrings, props.fontScale]);

	return appStyle;
}