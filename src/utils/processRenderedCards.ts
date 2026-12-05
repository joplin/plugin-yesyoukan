import Logger from "@joplin/utils/Logger";
import { CardToRender, Note, RenderedCard, RenderResult } from "./types";

const logger = Logger.create('YesYouCan: processRenderedCards');

export const cardIdPlaceHolder = 'YESYOUCANCARDIDTHATNEEDSTOBECHANGED';
export const titleBodyDivider = 'YESYOUKANTITLEBODYMARKER';
export const cardDivider = 'YESYOUKANCARDDIVIDER';

const cardIdRegex = new RegExp(cardIdPlaceHolder, 'g');
const checkboxRegex = new RegExp('checkboxclick:(unchecked|checked):([0-9]+)', 'g');

// Some Markdown features apply to the whole document rather than to the block where they appear:
// a table of contents lists all the headings of the document, footnotes are collected at the end of
// the document, and reference link or abbreviation definitions apply everywhere. Cards that use
// them cannot be rendered as part of the big document (see below), otherwise they would pick up
// the content of the other cards - so they are rendered on their own.
const standaloneRenderingRegexes = [
	// Same placeholders as markdown-it-toc-done-right: [toc], [[toc]], ${toc}, $<toc{...}>
	/^\s*(\$\{toc\}|\[\[?_?toc_?\]?\]|\$<toc(\{[^}]*\})?>)(\s|$)/im,
	// Footnote reference or definition
	/\[\^[^\]]+\]/,
	// Reference link definition, or abbreviation definition
	/^ {0,3}\*?\[[^\]]+\]:/m,
];

// Some blocks continue until they are explicitly closed: code fences, math blocks, HTML comments
// and some HTML elements. If a card leaves one of them open, it would swallow the dividers and the
// content of all the following cards of the big document (see #91), so the card is rendered on its
// own instead. This errs on the side of detecting too many blocks, which is harmless since the card
// is then just rendered separately.
export const hasUnclosedBlock = (markdown:string) => {
	let openFence:string|null = null;
	let mathBlockOpen = false;

	for (const rawLine of markdown.split('\n')) {
		// Remove the blockquote and list item markers, so that the blocks inside them are detected too
		const line = rawLine.replace(/^\s*((>|[-*+]|\d+[.)])\s*)*/, '').trimEnd();

		if (openFence) {
			const closingFence = line.match(/^(`{3,}|~{3,})$/);
			if (closingFence && closingFence[1][0] === openFence[0] && closingFence[1].length >= openFence.length) {
				openFence = null;
			}
			continue;
		}

		const openingFence = line.match(/^(`{3,})[^`]*$/) || line.match(/^(~{3,})/);
		if (openingFence) {
			openFence = openingFence[1];
			continue;
		}

		if (line.startsWith('$$')) {
			const isSingleLine = line.length > 4 && line.endsWith('$$');
			if (!isSingleLine) mathBlockOpen = !mathBlockOpen;
		}
	}

	if (openFence || mathBlockOpen) return true;

	if (markdown.lastIndexOf('<!--') > markdown.lastIndexOf('-->')) return true;

	for (const tagName of ['pre', 'script', 'style', 'textarea']) {
		const openingCount = (markdown.match(new RegExp(`<${tagName}[\\s>]`, 'gi')) || []).length;
		const closingCount = (markdown.match(new RegExp(`</${tagName}>`, 'gi')) || []).length;
		if (openingCount > closingCount) return true;
	}

	return false;
}

export const needsStandaloneRendering = (markdown:string) => {
	return standaloneRenderingRegexes.some(regex => regex.test(markdown)) || hasUnclosedBlock(markdown);
}

interface CardMarkdown {
	cardId: string;
	title: string;
	body: string;
}

interface RenderedGroupCard {
	titleHtml: string;
	bodyHtml: string;
	renderResult: RenderResult;
}

// For performance reasons, we concatenate the body of all the cards into one big document, and
// then send this to `renderMarkup`.
//
// It means that afterwards we need to fix up the document, in particular the checkboxes. The
// checkbox handlers are based on line number, which is going to be wrong if all the cards are
// concatenated.
const renderCardGroup = async (
	cards:CardMarkdown[],
	renderMarkup:(markup:string, options:any) => Promise<RenderResult>,
) => {
	const bigDoc:string[] = [];
	const cardLineIndexes:Record<string, number> = {};
	let currentCardLineIndex = 0;

	for (const card of cards) {
		if (bigDoc.length) bigDoc.push(cardDivider);

		bigDoc.push(card.title);
		bigDoc.push(titleBodyDivider);
		bigDoc.push(card.body);

		// Title Card 1
		//
		// YESYOUKANTITLEBODYMARKER
		// 
		// Line 1
		// Line 2
		//
		// YESYOUKANCARDDIVIDER
		//
		// Title Card 2
		//
		//

		cardLineIndexes[card.cardId] = currentCardLineIndex;

		currentCardLineIndex += 7 + card.body.split('\n').length;
	}

	const bigDocResult:RenderResult = await renderMarkup(
		bigDoc.join('\n\n'),
		{
			postMessageSyntax: 'cardPostMessage("' + cardIdPlaceHolder + '")'
		}
	);

	let bigDocHtml = bigDocResult.html
	bigDocHtml = bigDocHtml.replace(/^<div.*?>/, '');
	bigDocHtml = bigDocHtml.replace(/<\/div>$/, '');

	const bigDocSplitted = bigDocHtml.split('<p>' + cardDivider + '</p>');
	const rendered:Record<string, RenderedGroupCard> = {};

	let cardIndex:number = 0;
	for (const card of cards) {
		const cardId = card.cardId;
		const doc = bigDocSplitted[cardIndex] || '';
		const splitDoc = doc.split('<p>' + titleBodyDivider + '</p>').map(s => s.trim());
		let titleHtml = splitDoc[0] || '';
		let bodyHtml = splitDoc[1] || '';
		const cardLineIndex = cardLineIndexes[cardId];
		const bodyLineIndex = cardLineIndex + 4;

		bodyHtml = bodyHtml.replace(cardIdRegex, cardId);

		bodyHtml = bodyHtml.replace(checkboxRegex, (_s:string, checkedStatus:string, lineNumber:string) => {
			return `checkboxclick:${checkedStatus}:${Number(lineNumber) - bodyLineIndex}`;
		});

		rendered[cardId] = { titleHtml, bodyHtml, renderResult: bigDocResult };

		cardIndex++;
	}

	return rendered;
}

export default async (
	cardsToRender:Record<string, CardToRender>,
	fetchNote:(noteId:string) => Promise<Note>,
	renderMarkup:(markup:string, options:any) => Promise<RenderResult>,
) => {
	const cardIdToNotes:Record<string, Note|null> = {};
	const batchedCards:CardMarkdown[] = [];
	const standaloneCards:CardMarkdown[] = [];

	for (const [cardId, cardToRender] of Object.entries(cardsToRender)) {
		let titleToRender = '';
		let bodyToRender = '';
		cardIdToNotes[cardId] = null;

		if (cardToRender.source === "note") {
			let note:Note =  null;
			try {
				note = await fetchNote(cardToRender.noteId);
				cardIdToNotes[cardId] = note;
			} catch (error) {
				logger.warn('Could not find note associated with card:', cardToRender, error);

				note = {
					id: cardToRender.noteId,
					title: cardToRender.cardTitle || '',
					body: '',
					is_todo: 0,
					todo_completed: 0,
					todo_due: 0,
					deleted_time: 0,
					parent_id: '',
				}
			}

			titleToRender = note.title;
			bodyToRender = note.body.trim();
		} else { // source = card
			titleToRender = cardToRender.cardTitle;
			bodyToRender = cardToRender.cardBody.trim();
		}

		const card:CardMarkdown = { cardId, title: titleToRender, body: bodyToRender };

		if (needsStandaloneRendering(titleToRender + '\n' + bodyToRender)) {
			standaloneCards.push(card);
		} else {
			batchedCards.push(card);
		}
	}

	const groups:CardMarkdown[][] = standaloneCards.map(card => [card]);
	if (batchedCards.length) groups.push(batchedCards);

	const renderedGroups = await Promise.all(groups.map(group => renderCardGroup(group, renderMarkup)));
	const renderedCards:Record<string, RenderedGroupCard> = Object.assign({}, ...renderedGroups);

	const rendered:Record<string, RenderedCard> = {};

	for (const cardId of Object.keys(cardsToRender)) {
		const { titleHtml, bodyHtml, renderResult } = renderedCards[cardId];
		const note = cardIdToNotes[cardId];

		rendered[cardId] = {
			title: { html: titleHtml, cssStrings: renderResult.cssStrings, pluginAssets: renderResult.pluginAssets },
			body: { html: bodyHtml, cssStrings: renderResult.cssStrings, pluginAssets: renderResult.pluginAssets },
			noteExists: !!note,
			todo_due: note ? note.todo_due : 0,
			todo_completed:  note ? note.todo_completed : 0,
			is_todo: note ? note.is_todo : 0,
			deleted_time: note ? note.deleted_time : 0,
		}
	}

	return rendered;
}
