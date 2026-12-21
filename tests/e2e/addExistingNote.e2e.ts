// End-to-end tests for the "Add existing note..." stack menu item (see issue #59). On desktop it uses
// the app's GotoAnything dialog (simulated by the mock), and on mobile the board's own search dialog.
// Uses the same harness as touchScrolling.e2e.ts.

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

const clickAddExistingNote = async (stackIndex:number) => {
	await page.locator('.stack').nth(stackIndex).locator('.stack-header button').last().click();
	await page.getByRole('menuitem', { name: 'Add existing note...' }).click();
};

const openAddExistingNoteDialog = async (stackIndex:number) => {
	await clickAddExistingNote(stackIndex);
	await page.getByRole('dialog').waitFor();
};

const getResultTitles = async () => {
	// Let the search debounce and results render
	await page.waitForTimeout(400);
	return page.locator('.note-search-results [role="button"]').allTextContents();
};

// ---------------------------------------------------------------------------------------------
// Mobile: search dialog in the board
// ---------------------------------------------------------------------------------------------

test('mobile: no notes are listed until the user types something', async () => {
	await openBoard('mobile');
	await openAddExistingNoteDialog(1);

	assert.deepEqual(await getResultTitles(), []);
	await page.getByText('Type to search for a note').waitFor();

	await page.keyboard.type('meet');
	assert.deepEqual(await getResultTitles(), ['Meeting notes', 'Meeting agenda']);

	// Clearing the search hides the results again
	await page.getByRole('dialog').locator('input').fill('');
	assert.deepEqual(await getResultTitles(), []);
	await page.getByText('Type to search for a note').waitFor();
});

test('mobile: the number of results is capped to 100', async () => {
	await openBoard('mobile');
	await openAddExistingNoteDialog(1);

	await page.keyboard.type('project');
	assert.equal((await getResultTitles()).length, 100);
});

test('mobile: searching and clicking a note adds it to the stack', async () => {
	await openBoard('mobile');
	await openAddExistingNoteDialog(1);

	await page.keyboard.type('meet');
	await getResultTitles();

	await page.getByRole('button', { name: 'Meeting agenda' }).click();
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	const titles = await getStackCardTitles(1);
	assert.equal(titles[0], 'Meeting agenda', 'note should be added at the top of the stack');
	assert.equal(titles.length, 4);
});

test('mobile: the keyboard can be used to pick a note', async () => {
	await openBoard('mobile');
	await openAddExistingNoteDialog(0);

	await page.keyboard.type('meet');
	await getResultTitles();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	assert.equal((await getStackCardTitles(0))[0], 'Meeting agenda');
});

test('mobile: notes already on the board are not offered again', async () => {
	await openBoard('mobile');
	await openAddExistingNoteDialog(1);
	await page.keyboard.type('shopping');
	assert.deepEqual(await getResultTitles(), ['Shopping list']);
	await page.keyboard.press('Enter');
	await page.getByRole('dialog').waitFor({ state: 'detached' });

	await openAddExistingNoteDialog(2);
	await page.keyboard.type('shopping');
	assert.deepEqual(await getResultTitles(), []);
	await page.getByText('No matching notes').waitFor();
});

test('mobile: cancelling the dialog does not change the board', async () => {
	await openBoard('mobile');
	const before = await getStackCardTitles(1);

	await openAddExistingNoteDialog(1);
	await page.keyboard.press('Escape');
	await page.getByRole('dialog').waitFor({ state: 'detached' });

	assert.deepEqual(await getStackCardTitles(1), before);
});

// ---------------------------------------------------------------------------------------------
// Desktop: GotoAnything
// ---------------------------------------------------------------------------------------------

test('desktop: the note picked in GotoAnything is added to the stack', async () => {
	await openBoard('desktop');
	await page.evaluate(() => { window.__test.gotoAnythingNoteId = '33333333333333333333333333333333'; });

	await clickAddExistingNote(1);
	await page.waitForTimeout(400);

	assert.equal(await page.getByRole('dialog').count(), 0, 'the board search dialog should not be used');
	const titles = await getStackCardTitles(1);
	assert.equal(titles[0], 'Meeting agenda');
	assert.equal(titles.length, 4);
});

test('desktop: picking nothing in GotoAnything does not change the board', async () => {
	await openBoard('desktop');
	const before = await getStackCardTitles(1);

	await clickAddExistingNote(1);
	await page.waitForTimeout(400);

	assert.equal(await page.getByRole('dialog').count(), 0);
	assert.deepEqual(await getStackCardTitles(1), before);
});

test('mobile: when the search fails, the dialog says that nothing was found', async () => {
	await openBoard('mobile');
	await page.evaluate(() => { window.__test.searchError = 'Invalid query'; });

	await openAddExistingNoteDialog(1);
	await page.keyboard.type('meeting');

	await page.getByText('No matching notes').waitFor();
	assert.deepEqual(await getResultTitles(), []);
});

for (const [description, noteId, expectedMessage] of [
	['a note already on the board', '33333333333333333333333333333333', 'This note is already on the board.'],
	['the board itself', '0123456789abcdef0123456789abcdef', 'A board cannot be added to itself.'],
]) {
	test(`desktop: picking ${description} in GotoAnything tells the user why it cannot be added`, async () => {
		await openBoard('desktop');

		// Add "Meeting agenda" a first time
		await page.evaluate(() => { window.__test.gotoAnythingNoteId = '33333333333333333333333333333333'; });
		await clickAddExistingNote(1);
		await page.waitForTimeout(400);
		const before = await getStackCardTitles(1);

		const messages:string[] = [];
		page.on('dialog', async dialog => {
			messages.push(dialog.message());
			await dialog.dismiss();
		});

		await page.evaluate((noteId) => { window.__test.gotoAnythingNoteId = noteId; }, noteId);
		await clickAddExistingNote(1);
		await page.waitForTimeout(400);

		assert.deepEqual(messages, [expectedMessage]);
		assert.deepEqual(await getStackCardTitles(1), before);
	});
}
