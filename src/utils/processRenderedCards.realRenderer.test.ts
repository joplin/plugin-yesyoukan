// Tests `processRenderedCards` with the real Joplin Markdown renderer, since the way the cards are
// batched into one document depends on how Markdown is actually parsed. The renderer is loaded from
// a built Joplin repository: by default `../joplin` next to this repository, or the directory in the
// JOPLIN_REPO_DIR environment variable. The tests are skipped if it cannot be found.

import * as fs from 'fs';
import * as path from 'path';
import processRenderedCards from './processRenderedCards';
import { CardToRender, Note } from './types';

const joplinRepoDir = process.env.JOPLIN_REPO_DIR || path.resolve(__dirname, '../../../joplin');
const mdToHtmlPath = path.join(joplinRepoDir, 'packages/renderer/MdToHtml.js');
const rendererAvailable = fs.existsSync(mdToHtmlPath);

if (!rendererAvailable) {
	// eslint-disable-next-line no-console
	console.warn(`Skipping the real renderer tests - could not find ${mdToHtmlPath}`);
}

const describeIfRenderer = rendererAvailable ? describe : describe.skip;

describeIfRenderer('processRenderedCards (real renderer)', () => {

	let renderMarkup:(markup:string, options:any) => Promise<any>;

	beforeAll(() => {
		const MdToHtml = require(mdToHtmlPath).default;
		const mdToHtml = new MdToHtml({
			ResourceModel: { isResourceUrl: () => false, urlToId: ():string => null, fullPath: () => '' },
		});

		// Same options as the app `renderMarkup` command
		renderMarkup = async (markup, options) => {
			const result = await mdToHtml.render(markup, null, { ...options, splitted: true });
			return { html: result.html, cssStrings: result.cssStrings || [], pluginAssets: result.pluginAssets || [] };
		};
	});

	const renderCards = async (cards:{ title:string, body:string }[], notes:Record<string, string> = {}) => {
		const cardsToRender:Record<string, CardToRender> = {};
		for (const [index, card] of cards.entries()) {
			const noteId = notes[card.title] !== undefined ? card.title : '';
			cardsToRender['card' + index] = noteId ?
				{ source: 'note', noteId, cardTitle: '', cardBody: '' } :
				{ source: 'card', noteId: '', cardTitle: card.title, cardBody: card.body };
		}

		const fetchNote = async (noteId:string) => ({
			id: noteId, title: noteId, body: notes[noteId], parent_id: '', is_todo: 0, todo_due: 0, todo_completed: 0, deleted_time: 0,
		} as Note);

		return processRenderedCards(cardsToRender, fetchNote, renderMarkup);
	};

	it('should render inline code and code blocks', async () => {
		const result = await renderCards([
			{ title: 'Card 1', body: 'Inline `code` here' },
			{ title: 'Card 2', body: '```js\nconst x = 1;\n```' },
			{ title: 'Card 3', body: 'After the code' },
		]);

		expect(result.card0.body.html).toContain('<code class="inline-code">code</code>');
		expect(result.card1.body.html).toMatch(/<pre[^>]*>[\s\S]*const[\s\S]*<\/pre>/);
		// The fence is not displayed as text
		expect(result.card1.body.html).not.toContain('<p>```');
		expect(result.card2.title.html).toBe('<p>Card 3</p>');
		expect(result.card2.body.html).toBe('<p>After the code</p>');
	});

	it('should not let an unclosed code block swallow the following cards', async () => {
		const result = await renderCards([
			{ title: 'Broken card', body: '```javascript\nconst x = 1;' },
			{ title: 'Another card', body: 'This card comes after' },
			{ title: 'Last card', body: 'Last' },
		]);

		expect(result.card0.body.html).toContain('const x = 1;');
		expect(result.card1.title.html).toBe('<p>Another card</p>');
		expect(result.card1.body.html).toBe('<p>This card comes after</p>');
		expect(result.card2.title.html).toBe('<p>Last card</p>');
		expect(result.card2.body.html).toBe('<p>Last</p>');
	});

	it('should only include the card headings in a card table of contents', async () => {
		const result = await renderCards([
			{ title: 'Note 1', body: '' },
			{ title: 'Note 2', body: '' },
		], {
			'Note 1': '[TOC]\n\n# Heading 1\n\n## Heading 2',
			'Note 2': '[TOC]\n\n# Footing 1',
		});

		const toc = (html:string) => html.match(/<nav.*?<\/nav>/)[0];

		expect(toc(result.card0.body.html)).toContain('Heading 1');
		expect(toc(result.card0.body.html)).toContain('Heading 2');
		expect(toc(result.card0.body.html)).not.toContain('Footing 1');
		expect(toc(result.card1.body.html)).toContain('Footing 1');
		expect(toc(result.card1.body.html)).not.toContain('Heading 1');
	});

	it('should keep the footnotes in the card that defines them', async () => {
		const result = await renderCards([
			{ title: 'Card 1', body: 'Some text[^1]\n\n[^1]: First note' },
			{ title: 'Card 2', body: 'Plain card' },
			{ title: 'Card 3', body: 'Other text[^1]\n\n[^1]: Second note' },
		]);

		expect(result.card0.body.html).toContain('First note');
		expect(result.card0.body.html).not.toContain('Second note');
		expect(result.card1.body.html).toBe('<p>Plain card</p>');
		expect(result.card2.body.html).toContain('Second note');
		expect(result.card2.body.html).not.toContain('First note');
	});

	it('should set the checkbox line numbers relative to the card body', async () => {
		const result = await renderCards([
			{ title: 'Card 1', body: '- [ ] One\n- [ ] Two' },
			{ title: 'Card 2', body: '[TOC]\n\n- [ ] Three' },
			{ title: 'Card 3', body: 'Text\n\n- [ ] Four' },
		]);

		const lineNumbers = (html:string) => Array.from(html.matchAll(/checkboxclick:unchecked:(\d+)/g)).map(m => Number(m[1]));

		expect(lineNumbers(result.card0.body.html)).toEqual([0, 1]);
		expect(lineNumbers(result.card1.body.html)).toEqual([2]);
		expect(lineNumbers(result.card2.body.html)).toEqual([2]);
		expect(result.card2.body.html).toContain('cardPostMessage(&quot;card2&quot;)');
	});

});
