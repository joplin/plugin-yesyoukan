// End-to-end tests for the "Card maximum height" setting (see issue #100). The height is in pixels at
// the default font size (12px), and is scaled with the font size, like the previous fixed height of
// 20em. Uses the same harness as touchScrolling.e2e.js, with the "tallCard" scenario of the mock. The
// harness font size is 14px.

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

const openBoard = async (query) => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?scenario=tallCard' + query);
	await page.waitForFunction(() => document.querySelectorAll('.card .body p').length > 10);
	// Wait for the settings to be applied
	await page.waitForTimeout(300);
};

const getTallCard = () => page.evaluate(() => {
	const card = Array.from(document.querySelectorAll('.card')).find(c => c.textContent.includes('Tall card'));
	const body = card.querySelector('.body');
	return {
		maxHeight: getComputedStyle(card).maxHeight,
		height: card.getBoundingClientRect().height,
		bodyIsScrollable: body.scrollHeight > body.clientHeight,
	};
});

test('by default, the cards have the same maximum height as before (20 times the font size)', async () => {
	await openBoard('&platform=desktop');
	const card = await getTallCard();
	assert.equal(card.maxHeight, '280px');
	assert.ok(card.height <= 280);
	assert.equal(card.bodyIsScrollable, true);
});

test('the maximum height can be changed', async () => {
	await openBoard('&platform=desktop&cardMaxHeight=480');
	const card = await getTallCard();
	assert.equal(card.maxHeight, '560px');
	assert.ok(card.height > 280 && card.height <= 560);
	assert.equal(card.bodyIsScrollable, true);
});

test('the maximum height is scaled with the font size', async () => {
	// The mobile viewer font size is 24px instead of 16px, so the board font is 14 * 1.5 = 21px
	await openBoard('&platform=mobile&viewerFontSize=24');
	const card = await getTallCard();
	assert.equal(card.maxHeight, '420px');
});

test('0 means no maximum height', async () => {
	await openBoard('&platform=desktop&cardMaxHeight=0');
	const card = await getTallCard();
	assert.equal(card.maxHeight, 'none');
	assert.ok(card.height > 1000);
	assert.equal(card.bodyIsScrollable, false);
});
