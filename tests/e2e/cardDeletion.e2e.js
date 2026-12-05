// End-to-end tests for deleting a card linked to a note (see issue #96). Only the card is deleted,
// not the note, so the deletion can be undone like any other change. Uses the same harness as
// touchScrolling.e2e.js, with the "filtered" scenario of the mock, which has cards linked to notes.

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

const openBoard = async () => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=desktop&scenario=filtered');
	await page.waitForFunction(() => {
		const titles = Array.from(document.querySelectorAll('.card .title')).map(e => e.textContent.trim());
		return titles.length === 2 && titles.every(t => t.startsWith('Tagged'));
	});
};

const getCardTitles = () => page.locator('.card .title').allTextContents();

const lastSavedBody = () => page.evaluate(() => window.__test.savedBodies[window.__test.savedBodies.length - 1]);

test('deleting a card linked to a note keeps the note, and can be undone', async () => {
	await openBoard();

	const card = page.locator('.card', { has: page.locator('.title', { hasText: /^Tagged 1$/ }) });
	await card.locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();

	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 1);
	assert.deepEqual(await getCardTitles(), ['Tagged 2']);
	await page.waitForTimeout(500);
	assert.ok(!(await lastSavedBody()).includes('Tagged 1'));

	// The note itself has not been deleted
	assert.ok(!(await page.evaluate(() => window.__test.unhandledMessages)).includes('deleteNote'));

	await page.getByRole('button', { name: 'Undo' }).click();

	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 2);
	assert.deepEqual(await getCardTitles(), ['Tagged 1', 'Tagged 2']);
	await page.waitForTimeout(500);
	assert.ok((await lastSavedBody()).includes('## [Tagged 1](:/a1000000000000000000000000000000)'));
});
