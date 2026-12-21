// End-to-end tests for collapsing stacks (see issue #40) and the undo history. The collapsed state is
// saved in the board, so collapsing is undone like any other change. Uses the same harness as
// touchScrolling.e2e.ts.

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

const openBoard = async () => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=desktop');
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

const getStackCardTitles = (stackIndex:number) => {
	return page.locator('.stack').nth(stackIndex).locator('.card .title').allTextContents();
};

const isCollapsed = (stackIndex:number) => page.locator('.stack').nth(stackIndex).evaluate(e => e.classList.contains('-collapsed'));

const undo = async () => {
	await page.getByRole('button', { name: 'Undo' }).click();
	await page.waitForTimeout(400);
};

test('collapsing a stack can be undone, without undoing the previous change', async () => {
	await openBoard();

	// Delete a card, then collapse another stack
	await page.locator('.stack').nth(1).locator('.card').nth(0).locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.waitForTimeout(400);
	await page.locator('.stack').nth(2).getByRole('button', { name: 'Collapse stack', exact: true }).click();
	await page.waitForTimeout(400);
	assert.equal(await isCollapsed(2), true);

	// The first undo only expands the stack again
	await undo();
	assert.equal(await isCollapsed(2), false);
	assert.deepEqual(await getStackCardTitles(1), ['Doing 2', 'Doing 3']);

	// The second one brings back the card
	await undo();
	assert.equal(await isCollapsed(2), false);
	assert.deepEqual(await getStackCardTitles(1), ['Doing 1', 'Doing 2', 'Doing 3']);
});
