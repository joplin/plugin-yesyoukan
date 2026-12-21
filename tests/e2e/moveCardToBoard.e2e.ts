// End-to-end tests for the "Move to board..." card menu item (see issue #70). Uses the same harness
// as touchScrolling.e2e.ts.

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

const openBoard = async (platform:'desktop'|'mobile') => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=' + platform);
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

const getStackCardTitles = (stackIndex:number) => {
	return page.locator('.stack').nth(stackIndex).locator('.card .title').allTextContents();
};

const openMoveDialog = async (stackIndex:number, cardIndex:number) => {
	await page.locator('.stack').nth(stackIndex).locator('.card').nth(cardIndex).locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Move to board...' }).click();
	await page.getByRole('dialog').waitFor();
};

const getResultTitles = async () => {
	// Let the results render
	await page.waitForTimeout(400);
	return page.locator('.note-search-results [role="button"]').allTextContents();
};

const getMovedCards = () => page.evaluate(() => window.__test.movedCards);

for (const platform of ['desktop', 'mobile'] as const) {
	test(`${platform}: all the other boards are listed, and can be filtered`, async () => {
		await openBoard(platform);
		await openMoveDialog(1, 0);

		assert.deepEqual(await getResultTitles(), ['Personal board', 'Work board']);

		await page.keyboard.type('work');
		assert.deepEqual(await getResultTitles(), ['Work board']);

		await page.getByRole('dialog').locator('input').fill('nothing');
		assert.deepEqual(await getResultTitles(), []);
		await page.getByText('No other board found').waitFor();
	});

	test(`${platform}: picking a board moves the card to it`, async () => {
		await openBoard(platform);
		const before = await getStackCardTitles(1);

		await openMoveDialog(1, 1);
		await getResultTitles();
		await page.getByRole('button', { name: 'Work board' }).click();
		await page.getByRole('dialog').waitFor({ state: 'detached' });
		await page.waitForTimeout(400);

		assert.deepEqual(await getStackCardTitles(1), [before[0], before[2]]);

		const movedCards = await getMovedCards();
		assert.equal(movedCards.length, 1);
		assert.equal(movedCards[0].targetNoteId, 'b2000000000000000000000000000000');
		assert.equal(movedCards[0].stackTitle, 'Doing');
		assert.equal(movedCards[0].card.title, 'Doing 2');
		assert.match(movedCards[0].card.body, /Some body text for this card/);

		// The card is also removed from the saved note
		const savedBody = await page.evaluate(() => window.__test.savedBodies[window.__test.savedBodies.length - 1]);
		assert.ok(!savedBody.includes('## Doing 2'), 'card should be removed from the note');
		assert.ok(savedBody.includes('## Doing 1'));
	});
}

test('the keyboard can be used to pick a board', async () => {
	await openBoard('mobile');
	await openMoveDialog(0, 0);

	await getResultTitles();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	const movedCards = await getMovedCards();
	assert.equal(movedCards[0].targetNoteId, 'b2000000000000000000000000000000');
	assert.equal((await getStackCardTitles(0)).length, 24);
});

test('cancelling the dialog does not change the board', async () => {
	await openBoard('mobile');
	const before = await getStackCardTitles(1);

	await openMoveDialog(1, 0);
	await page.keyboard.press('Escape');
	await page.getByRole('dialog').waitFor({ state: 'detached' });

	assert.deepEqual(await getStackCardTitles(1), before);
	assert.deepEqual(await getMovedCards(), []);
});

test('the card stays on the board if it could not be moved', async () => {
	await openBoard('mobile');
	const before = await getStackCardTitles(1);
	await page.evaluate(() => { window.__test.moveCardToBoardError = 'Note is not a board'; });

	let alertMessage = '';
	page.on('dialog', async dialog => {
		alertMessage = dialog.message();
		await dialog.dismiss();
	});

	await openMoveDialog(1, 0);
	await getResultTitles();
	await page.getByRole('button', { name: 'Work board' }).click();
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	assert.match(alertMessage, /Could not move the card: Note is not a board/);
	assert.deepEqual(await getStackCardTitles(1), before);
});

test('a moved card cannot be brought back with undo', async () => {
	await openBoard('desktop');
	// The first toolbar button. It cannot be found by name, since it has no label when it is disabled.
	const undoButton = page.locator('.main-toolbar button').first();

	// Make a change that can be undone, then move a card
	await page.locator('.stack').nth(1).locator('.card').nth(0).locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.waitForTimeout(400);
	assert.equal(await undoButton.isEnabled(), true);

	await openMoveDialog(1, 0);
	await getResultTitles();
	await page.getByRole('button', { name: 'Work board' }).click();
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	// Undoing the deletion would also bring back the moved card, which is now on the other board,
	// so the history is cleared
	assert.deepEqual(await getStackCardTitles(1), ['Doing 3']);
	assert.equal(await undoButton.isEnabled(), false);
});
