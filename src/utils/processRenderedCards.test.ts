import { parseNote } from "./noteParser";
import processRenderedCards, { hasUnclosedBlock, needsStandaloneRendering } from "./processRenderedCards";
import { CardToRender, RenderResult } from "./types";

const docMarkdown = `# Backlog

## Card 1

- [x] Checkbox 1 1
- [ ] Checkbox 1 2

## Card 2

- [ ] Checkbox 2 1
- [ ] Checkbox 2 2

# In progress

# Done

\`\`\`kanban-settings
# Do not remove this block
\`\`\`
`;

const bigDocHtml = `<div id="rendered-md"><p>Card 1</p>
<p>YESYOUKANTITLEBODYMARKER</p>
<ul>
<li class="md-checkbox joplin-checkbox"><div class="checkbox-wrapper"><input type="checkbox" id="md-checkbox-4" onclick="
		try {
			if (this.checked) {
				this.setAttribute('checked', 'checked');
			} else {
				this.removeAttribute('checked');
			}

			cardPostMessage(&quot;YESYOUCANCARDIDTHATNEEDSTOBECHANGED&quot;)('checkboxclick:checked:4');
			const label = document.getElementById(&quot;cb-label-md-checkbox-4&quot;);
			label.classList.remove(this.checked ? 'checkbox-label-unchecked' : 'checkbox-label-checked');
			label.classList.add(this.checked ? 'checkbox-label-checked' : 'checkbox-label-unchecked');
		} catch (error) {
			console.warn('Checkbox unchecked:4 error', error);
		}
		return true;
	"><label id="cb-label-md-checkbox-4" for="md-checkbox-4" class="checkbox-label-unchecked">Checkbox 1 1</label></div></li>
<li class="md-checkbox joplin-checkbox"><div class="checkbox-wrapper"><input type="checkbox" id="md-checkbox-5" onclick="
		try {
			if (this.checked) {
				this.setAttribute('checked', 'checked');
			} else {
				this.removeAttribute('checked');
			}

			cardPostMessage(&quot;YESYOUCANCARDIDTHATNEEDSTOBECHANGED&quot;)('checkboxclick:unchecked:5');
			const label = document.getElementById(&quot;cb-label-md-checkbox-5&quot;);
			label.classList.remove(this.checked ? 'checkbox-label-unchecked' : 'checkbox-label-checked');
			label.classList.add(this.checked ? 'checkbox-label-checked' : 'checkbox-label-unchecked');
		} catch (error) {
			console.warn('Checkbox unchecked:5 error', error);
		}
		return true;
	"><label id="cb-label-md-checkbox-5" for="md-checkbox-5" class="checkbox-label-unchecked">Checkbox 1 2</label></div></li>
</ul>
<p>YESYOUKANCARDDIVIDER</p>
<p>Card 2</p>
<p>YESYOUKANTITLEBODYMARKER</p>
<ul>
<li class="md-checkbox joplin-checkbox"><div class="checkbox-wrapper"><input type="checkbox" id="md-checkbox-6" onclick="
		try {
			if (this.checked) {
				this.setAttribute('checked', 'checked');
			} else {
				this.removeAttribute('checked');
			}

			cardPostMessage(&quot;YESYOUCANCARDIDTHATNEEDSTOBECHANGED&quot;)('checkboxclick:unchecked:13');
			const label = document.getElementById(&quot;cb-label-md-checkbox-6&quot;);
			label.classList.remove(this.checked ? 'checkbox-label-unchecked' : 'checkbox-label-checked');
			label.classList.add(this.checked ? 'checkbox-label-checked' : 'checkbox-label-unchecked');
		} catch (error) {
			console.warn('Checkbox unchecked:13 error', error);
		}
		return true;
	"><label id="cb-label-md-checkbox-6" for="md-checkbox-6" class="checkbox-label-unchecked">Checkbox 2 1</label></div></li>
<li class="md-checkbox joplin-checkbox"><div class="checkbox-wrapper"><input type="checkbox" id="md-checkbox-7" onclick="
		try {
			if (this.checked) {
				this.setAttribute('checked', 'checked');
			} else {
				this.removeAttribute('checked');
			}

			cardPostMessage(&quot;YESYOUCANCARDIDTHATNEEDSTOBECHANGED&quot;)('checkboxclick:unchecked:14');
			const label = document.getElementById(&quot;cb-label-md-checkbox-7&quot;);
			label.classList.remove(this.checked ? 'checkbox-label-unchecked' : 'checkbox-label-checked');
			label.classList.add(this.checked ? 'checkbox-label-checked' : 'checkbox-label-unchecked');
		} catch (error) {
			console.warn('Checkbox unchecked:14 error', error);
		}
		return true;
	"><label id="cb-label-md-checkbox-7" for="md-checkbox-7" class="checkbox-label-unchecked">Checkbox 2 2</label></div></li>
</ul>
</div>`

// Very rough Markdown renderer that, like the real one, has features that apply to the whole
// document: `[TOC]` lists all the headings of the document, and footnote definitions are moved to
// the end of the document. Checkboxes are rendered with their line number in the document.
const fakeRenderMarkup = async (markup:string, _options:any):Promise<RenderResult> => {
	const lines = markup.split('\n');
	const headings = lines.filter(l => l.startsWith('#')).map(l => l.replace(/^#+\s*/, ''));
	const output:string[] = [];
	const footnotes:string[] = [];

	for (const [lineIndex, line] of lines.entries()) {
		if (!line.trim()) continue;
		if (line.trim().toLowerCase() === '[toc]') {
			output.push('<ul class="toc">' + headings.map(h => `<li>${h}</li>`).join('') + '</ul>');
		} else if (line.startsWith('#')) {
			output.push(`<h1>${line.replace(/^#+\s*/, '')}</h1>`);
		} else if (line.startsWith('[^')) {
			footnotes.push(`<li class="footnote">${line}</li>`);
		} else if (line.startsWith('- [ ] ')) {
			output.push(`<input onclick="cardPostMessage(&quot;YESYOUCANCARDIDTHATNEEDSTOBECHANGED&quot;)('checkboxclick:unchecked:${lineIndex}')">${line.substring(6)}`);
		} else {
			output.push(`<p>${line}</p>`);
		}
	}

	if (footnotes.length) output.push('<ol class="footnotes">' + footnotes.join('') + '</ol>');

	return { html: '<div id="rendered-md">' + output.join('\n') + '</div>', cssStrings: [], pluginAssets: [] };
};

const makeCardsToRender = (cards:{ title:string, body:string }[]) => {
	const output:Record<string, CardToRender> = {};
	for (const [index, card] of cards.entries()) {
		output['card' + index] = { source: 'card', cardTitle: card.title, cardBody: card.body, noteId: '' };
	}
	return output;
};

describe('processRenderedCards', () => {

	it('should process a rendered card', async () => {
		const board = await parseNote('', docMarkdown);
		const cardsToRender:Record<string, CardToRender> = {};

		for (const card of board.stacks[0].cards) {
			cardsToRender[card.id] = {
				source: 'card',
				cardBody: card.body,
				cardTitle: card.title,
				noteId: '',
			}
		}

		const result = await processRenderedCards(cardsToRender, async (noteId:string) => { return null; }, async (_markup:string, _options:any) => {
			return {
				cssStrings: [],
				html: bigDocHtml,
				pluginAssets: [],
			}
		});

		const cardIds = Object.keys(result);
	
		const renderedCard1 = result[cardIds[0]];
		const renderedCard2 = result[cardIds[1]];

		expect(renderedCard1.body.html.includes('checkboxclick:checked:0'));
		expect(renderedCard1.body.html.includes('checkboxclick:unchecked:1'));
		expect(renderedCard1.body.html.includes('cardPostMessage(&quot;' + cardIds[0] + '&quot;)'));

		expect(renderedCard2.body.html.includes('checkboxclick:unchecked:0'));
		expect(renderedCard2.body.html.includes('checkboxclick:unchecked:1'));
		expect(renderedCard1.body.html.includes('cardPostMessage(&quot;' + cardIds[1] + '&quot;)'));
	});

	it('should handle cards with unclosed code blocks', async () => {
		// This markdown has an unclosed code block which could cause the dividers
		// to be absorbed into a <pre><code> block instead of being wrapped in <p> tags
		const markdownWithUnclosedCodeBlock = `# To Do

## Broken card

\`\`\`javascript
const x = 1;

## Another card

This card comes after

# Done

\`\`\`kanban-settings
# Do not remove this block
\`\`\`
`;

		const board = await parseNote('', markdownWithUnclosedCodeBlock);
		const cardsToRender: Record<string, CardToRender> = {};

		for (const stack of board.stacks) {
			for (const card of stack.cards) {
				cardsToRender[card.id] = {
					source: 'card',
					cardBody: card.body,
					cardTitle: card.title,
					noteId: '',
				};
			}
		}

		// Simulate what the markdown renderer might produce when code blocks interfere with dividers
		// The divider ends up inside the <pre> block instead of being a <p>
		const problematicHtml = `<div id="rendered-md"><p>Broken card</p>
<p>YESYOUKANTITLEBODYMARKER</p>
<pre><code class="language-javascript">const x = 1;

YESYOUKANCARDDIVIDER

Another card

YESYOUKANTITLEBODYMARKER

This card comes after
</code></pre>
</div>`;

		// This should not throw an error - it should handle the missing splits gracefully
		const result = await processRenderedCards(
			cardsToRender,
			async (_noteId: string) => null,
			async (_markup: string, _options: any) => ({
				cssStrings: [],
				html: problematicHtml,
				pluginAssets: [],
			})
		);

		// The result should exist and have entries for the cards
		expect(result).toBeDefined();
		const cardIds = Object.keys(result);
		expect(cardIds.length).toBeGreaterThan(0);

		// Each card should have title and body (even if empty due to parsing issues)
		for (const cardId of cardIds) {
			expect(result[cardId]).toBeDefined();
			expect(result[cardId].title).toBeDefined();
			expect(result[cardId].body).toBeDefined();
		}
	});

	it('should render code blocks with backticks correctly', async () => {
		const markdownWithCodeBlock = `# To Do

## Card with code

\`\`\`javascript
const x = 1;
\`\`\`

# Done

\`\`\`kanban-settings
# Do not remove this block
\`\`\`
`;

		const board = await parseNote('', markdownWithCodeBlock);
		const cardsToRender: Record<string, CardToRender> = {};

		for (const stack of board.stacks) {
			for (const card of stack.cards) {
				cardsToRender[card.id] = {
					source: 'card',
					cardBody: card.body,
					cardTitle: card.title,
					noteId: '',
				};
			}
		}

		// Simulate the rendered code block (see processRenderedCards.realRenderer.test.ts for the real renderer)
		const properHtml = `<div id="rendered-md"><p>Card with code</p>
<p>YESYOUKANTITLEBODYMARKER</p>
<pre><code class="language-javascript">const x = 1;
</code></pre>
</div>`;

		const result = await processRenderedCards(
			cardsToRender,
			async (_noteId: string) => null,
			async (_markup: string, _options: any) => ({
				cssStrings: [],
				html: properHtml,
				pluginAssets: [],
			})
		);

		expect(result).toBeDefined();
		const cardIds = Object.keys(result);
		expect(cardIds.length).toBe(1);

		const card = result[cardIds[0]];
		expect(card.body.html).toContain('const x = 1;');
	});

	it('should only include the card headings in a card table of contents', async () => {
		const cardsToRender = makeCardsToRender([
			{ title: 'Card 1', body: '[TOC]\n\n# Heading 1\n\n## Heading 2' },
			{ title: 'Card 2', body: '[TOC]\n\n# Footing 1' },
			{ title: 'Card 3', body: 'No heading here' },
		]);

		const result = await processRenderedCards(cardsToRender, async () => null, fakeRenderMarkup);

		expect(result.card0.body.html).toContain('<ul class="toc"><li>Heading 1</li><li>Heading 2</li></ul>');
		expect(result.card1.body.html).toContain('<ul class="toc"><li>Footing 1</li></ul>');
		expect(result.card2.body.html).toBe('<p>No heading here</p>');
		expect(result.card0.title.html).toBe('<p>Card 1</p>');
		expect(result.card1.title.html).toBe('<p>Card 2</p>');
		expect(result.card2.title.html).toBe('<p>Card 3</p>');
	});

	it('should keep the footnotes in the card that defines them', async () => {
		const cardsToRender = makeCardsToRender([
			{ title: 'Card 1', body: 'Some text[^1]\n\n[^1]: First note' },
			{ title: 'Card 2', body: 'Plain card' },
			{ title: 'Card 3', body: 'Other text[^1]\n\n[^1]: Second note' },
		]);

		const result = await processRenderedCards(cardsToRender, async () => null, fakeRenderMarkup);

		expect(result.card0.body.html).toContain('First note');
		expect(result.card0.body.html).not.toContain('Second note');
		expect(result.card1.body.html).toBe('<p>Plain card</p>');
		expect(result.card2.body.html).toContain('Second note');
		expect(result.card2.body.html).not.toContain('First note');
	});

	it('should set the checkbox line numbers relative to the card body', async () => {
		const cardsToRender = makeCardsToRender([
			{ title: 'Card 1', body: '- [ ] One\n- [ ] Two' },
			{ title: 'Card 2', body: '[TOC]\n\n- [ ] Three' },
			{ title: 'Card 3', body: 'Text\n\n- [ ] Four' },
		]);

		const result = await processRenderedCards(cardsToRender, async () => null, fakeRenderMarkup);

		expect(result.card0.body.html).toContain('checkboxclick:unchecked:0\')">One');
		expect(result.card0.body.html).toContain('checkboxclick:unchecked:1\')">Two');
		expect(result.card1.body.html).toContain('checkboxclick:unchecked:2\')">Three');
		expect(result.card2.body.html).toContain('checkboxclick:unchecked:2\')">Four');
		expect(result.card1.body.html).toContain('cardPostMessage(&quot;card1&quot;)');
		expect(result.card2.body.html).toContain('cardPostMessage(&quot;card2&quot;)');
	});

	it('should render the cards in a single document when possible', async () => {
		const cardsToRender = makeCardsToRender([
			{ title: 'Card 1', body: 'One' },
			{ title: 'Card 2', body: '[TOC]\n\n# Heading' },
			{ title: 'Card 3', body: 'Three' },
			{ title: 'Card 4', body: 'Four' },
		]);

		const renderedDocs:string[] = [];
		await processRenderedCards(cardsToRender, async () => null, async (markup, options) => {
			renderedDocs.push(markup);
			return fakeRenderMarkup(markup, options);
		});

		expect(renderedDocs.length).toBe(2);
	});

	it('should detect the cards that need to be rendered on their own', () => {
		const testCases:[string, boolean][] = [
			['[TOC]', true],
			['Some text\n\n[toc]\n\nMore', true],
			['[[toc]]', true],
			['${toc}', true],
			['Text with footnote[^1]', true],
			['[link]: https://example.com', true],
			['*[HTML]: Hyper Text Markup Language', true],
			['Just [a link](https://example.com)', false],
			['- [ ] Checkbox\n- [x] Checked', false],
			['Talking about [TOC] in a sentence', false],
			['# Heading', false],
		];

		for (const [markdown, expected] of testCases) {
			expect([markdown, needsStandaloneRendering(markdown)]).toEqual([markdown, expected]);
		}
	});

	it('should detect the blocks that are left open', () => {
		const testCases:[string, boolean][] = [
			['```js\nconst x = 1;\n```', false],
			['```js\nconst x = 1;', true],
			['Text\n\n```\ncode', true],
			['````\n```\nstill code\n````', false],
			['````\ncode\n```', true],
			['~~~\ncode\n~~~', false],
			['~~~\ncode\n```', true],
			['> ```\n> code', true],
			['- ```\n  code\n  ```', false],
			['Inline `code` here', false],
			['Some ``` inline backticks', false],
			['$$\nx^2\n$$', false],
			['$$\nx^2', true],
			['$$x^2$$', false],
			['<!-- comment -->', false],
			['<!-- comment', true],
			['<pre>\ncode\n</pre>', false],
			['<pre>\ncode', true],
			['<pre class="x">', true],
			['<b>bold</b>', false],
		];

		for (const [markdown, expected] of testCases) {
			expect([markdown, hasUnclosedBlock(markdown)]).toEqual([markdown, expected]);
			if (expected) expect(needsStandaloneRendering(markdown)).toBe(true);
		}
	});

});
