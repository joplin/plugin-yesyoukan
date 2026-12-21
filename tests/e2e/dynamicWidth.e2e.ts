// End-to-end tests for the stack width (see issue #99). With "stack dynamic width" enabled, the stacks
// must fit the window, even when a card contains a code block with a very long line - the code block
// should scroll instead. Long words that do not fit on one line, such as URLs, are broken so that they
// are not cut off at the edge of the card. Uses the same harness as touchScrolling.e2e.ts, with the
// "longCode" scenario of the mock.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright-core';

const harnessUrl = new URL('harness.html', import.meta.url).href;

let browser:Browser;
let page:Page;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (query:string, width:number) => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width, height: 800 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=desktop&scenario=longCode' + query);
	await page.waitForFunction(() => !!document.querySelector('.card pre code') && document.querySelectorAll('.card .body p').length > 0);
	// Let the layout settle, since the bug only appeared once the card content was rendered
	await page.waitForTimeout(300);
};

const getLayout = () => page.evaluate(() => {
	const stacks = document.querySelector('.stacks')!;
	const pre = document.querySelector('.card pre')!;
	return {
		stackWidths: Array.from(document.querySelectorAll('.stack')).map(e => e.getBoundingClientRect().width),
		boardIsScrollable: stacks.scrollWidth > stacks.clientWidth,
		codeIsScrollable: pre.scrollWidth > pre.clientWidth,
		codeWidth: pre.getBoundingClientRect().width,
	};
});

// Checks that the long words are wrapped, instead of being cut off at the edge of the card
const assertLongWordsWrapped = async () => {
	const result = await page.evaluate(() => {
		const url = Array.from(document.querySelectorAll('.card .body p')).find(p => p.textContent?.includes('https://'))!;
		const titleCard = Array.from(document.querySelectorAll('.card')).find(c => c.textContent?.includes('Averyvery'))!;
		const cardRect = titleCard.getBoundingClientRect();
		const titleRect = titleCard.querySelector('.title')!.getBoundingClientRect();
		const kebabRect = titleCard.querySelector('.kebab-button-wrapper')!.getBoundingClientRect();
		const lineHeight = parseFloat(getComputedStyle(url).lineHeight) || 20;
		return {
			urlOverflows: url.scrollWidth > url.clientWidth,
			urlLineCount: Math.round(url.getBoundingClientRect().height / lineHeight),
			titleOverflows: titleRect.right > cardRect.right,
			titleIsWrapped: titleRect.height > 30,
			kebabIsInCard: kebabRect.right <= cardRect.right,
		};
	});

	assert.equal(result.urlOverflows, false);
	assert.ok(result.urlLineCount >= 2, `URL is not wrapped: ${result.urlLineCount} line(s)`);
	assert.equal(result.titleOverflows, false);
	assert.equal(result.titleIsWrapped, true);
	assert.equal(result.kebabIsInCard, true);
};

test('dynamic width: the stacks fit the window when a card contains a long line of code', async () => {
	await openBoard('&stackDynamicWidth=1', 1280);
	const layout = await getLayout();

	assert.equal(layout.stackWidths.length, 3);
	for (const width of layout.stackWidths) {
		assert.ok(width < 1280 / 3, `Stack is too wide: ${width}px`);
		assert.ok(width > 1280 / 3 - 50, `Stack is too narrow: ${width}px`);
	}
	assert.equal(layout.boardIsScrollable, false);

	// The code block scrolls within the card
	assert.ok(layout.codeWidth < 1280 / 3);
	assert.equal(layout.codeIsScrollable, true);

	await assertLongWordsWrapped();
});

test('fixed width: the stacks keep their width and the board scrolls when the window is too narrow', async () => {
	await openBoard('', 600);
	const layout = await getLayout();

	assert.deepEqual(layout.stackWidths, [270, 270, 270]);
	assert.equal(layout.boardIsScrollable, true);
	assert.equal(layout.codeIsScrollable, true);

	await assertLongWordsWrapped();
});
