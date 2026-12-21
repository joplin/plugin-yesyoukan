// End-to-end tests for the card font (see issue #107). On desktop, the cards use the app "Viewer and
// Rich Text Editor font family" setting, since they are rendered Markdown like the note viewer. Uses
// the same harness as touchScrolling.e2e.ts, with the "richContent" scenario of the mock.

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

const openBoard = async (query:string) => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=desktop&scenario=richContent' + query);
	await page.waitForFunction(() => !!document.querySelector('.card td'));
	// Wait for the app settings to be applied
	await page.waitForTimeout(300);
};

const getFonts = () => page.evaluate(() => {
	const font = (selector:string) => getComputedStyle(document.querySelector(selector)!).fontFamily;
	return {
		app: font('.app'),
		stackTitle: font('.stack .stack-header h2'),
		cardTitle: font('.card .title'),
		cardBody: font('.card .body p'),
		tableHeader: font('.card th'),
		tableCell: font('.card td'),
		code: font('.card pre'),
	};
});

test('the cards use the app viewer font', async () => {
	await openBoard('&viewerFontFamily=' + encodeURIComponent('Courier New'));
	const fonts = await getFonts();

	for (const key of ['cardTitle', 'cardBody', 'tableHeader', 'tableCell'] as const) {
		assert.ok(fonts[key].startsWith('"Courier New", '), `${key}: ${fonts[key]}`);
	}

	// The code blocks and the rest of the board are not changed
	assert.ok(fonts.code.startsWith('monospace'), fonts.code);
	assert.equal(fonts.stackTitle, fonts.app);
	assert.ok(!fonts.app.includes('Courier New'));
});

test('the cards use the board font when the app viewer font is not set', async () => {
	await openBoard('');
	const fonts = await getFonts();

	assert.equal(fonts.cardTitle, fonts.app);
	assert.equal(fonts.cardBody, fonts.app);
});
