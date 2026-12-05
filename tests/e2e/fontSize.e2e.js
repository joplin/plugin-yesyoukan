// End-to-end tests for the board font size, which follows the app "Viewer font size" setting on
// mobile (see issue #69). Uses the same harness as touchScrolling.e2e.js. The harness sets
// `--joplin-font-size` to 14px.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright-core');

const harnessUrl = 'file://' + path.resolve(__dirname, 'harness.html');

let browser;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const getFontSizes = async (query) => {
	const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	try {
		page.on('pageerror', error => { throw error; });
		await page.goto(harnessUrl + query);
		await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title').textContent);
		// Let the app settings load
		await page.waitForTimeout(300);

		return await page.evaluate(() => {
			const fontSize = (selector) => getComputedStyle(document.querySelector(selector)).fontSize;
			return {
				app: fontSize('.app'),
				stackTitle: fontSize('.stack-header .title'),
				cardTitle: fontSize('.card .title'),
			};
		});
	} finally {
		await page.context().close();
	}
};

test('the board uses the default font size when the viewer font size is the default', async () => {
	const sizes = await getFontSizes('?platform=mobile&viewerFontSize=16');
	assert.equal(sizes.app, '14px');
	assert.equal(sizes.stackTitle, '21px');
});

test('the board uses the default font size when the viewer font size is not available', async () => {
	const sizes = await getFontSizes('?platform=desktop');
	assert.equal(sizes.app, '14px');
	assert.equal(sizes.stackTitle, '21px');
});

test('the board font size follows a smaller viewer font size', async () => {
	const sizes = await getFontSizes('?platform=mobile&viewerFontSize=12');
	assert.equal(sizes.app, '10.5px');
	assert.equal(sizes.stackTitle, '15.75px');
	// Card titles are h3 elements, which are 1.17em
	assert.equal(sizes.cardTitle, '12.285px');
});

test('the board font size follows a larger viewer font size', async () => {
	const sizes = await getFontSizes('?platform=mobile&viewerFontSize=24');
	assert.equal(sizes.app, '21px');
	assert.equal(sizes.stackTitle, '31.5px');
});
