// End-to-end tests for the stack width (see issue #99). With "stack dynamic width" enabled, the stacks
// must fit the window, even when a card contains a code block with a very long line - the code block
// should scroll instead. Uses the same harness as touchScrolling.e2e.js, with the "longCode" scenario
// of the mock.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright-core');

const harnessUrl = 'file://' + path.resolve(__dirname, 'harness.html');

let browser;
let page;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (query, width) => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width, height: 800 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=desktop&scenario=longCode' + query);
	await page.waitForFunction(() => !!document.querySelector('.card pre code'));
	// Let the layout settle, since the bug only appeared once the card content was rendered
	await page.waitForTimeout(300);
};

const getLayout = () => page.evaluate(() => {
	const stacks = document.querySelector('.stacks');
	const pre = document.querySelector('.card pre');
	return {
		stackWidths: Array.from(document.querySelectorAll('.stack')).map(e => e.getBoundingClientRect().width),
		boardIsScrollable: stacks.scrollWidth > stacks.clientWidth,
		codeIsScrollable: pre.scrollWidth > pre.clientWidth,
		codeWidth: pre.getBoundingClientRect().width,
	};
});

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
});

test('fixed width: the stacks keep their width and the board scrolls when the window is too narrow', async () => {
	await openBoard('', 600);
	const layout = await getLayout();

	assert.deepEqual(layout.stackWidths, [270, 270, 270]);
	assert.equal(layout.boardIsScrollable, true);
	assert.equal(layout.codeIsScrollable, true);
});
