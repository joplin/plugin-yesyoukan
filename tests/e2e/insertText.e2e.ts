// End-to-end tests for the text that the app inserts in the editor, for example with "Link to note"
// (see issue #93). The plugin receives it with `editors.onInsertText` and forwards it to the board
// with an "insertText" message, and the board inserts it in the card being edited. Uses the same
// harness as touchScrolling.e2e.ts.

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

const noteLink = '[Target note](:/0123456789abcdef0123456789abcdef)';

const openBoard = async () => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	page.on('dialog', dialog => dialog.accept());
	await page.goto(harnessUrl + '?platform=desktop');
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

// Starts editing a card of the "Doing" stack, and returns its editor
const startEditing = async (cardIndex:number) => {
	const card = page.locator('.stack').nth(1).locator('.card').nth(cardIndex);
	await card.locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Edit' }).click();
	const editor = card.locator('textarea.note-editor');
	await editor.waitFor();
	// The editor is focused on the next animation frame
	await page.waitForTimeout(300);
	return editor;
};

// "Link to note" opens a dialog in the app, so the board loses the focus before the text is inserted
const insertTextFromApp = async (text:string) => {
	await page.evaluate(async (text) => {
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		await window.__test.sendMessage({ type: 'insertText', value: text });
	}, text);
};

const lastSavedBody = () => page.evaluate(() => window.__test.savedBodies[window.__test.savedBodies.length - 1]);

test('the text is inserted at the cursor position of the card being edited, and saved with the card', async () => {
	await openBoard();
	const editor = await startEditing(0);
	await editor.fill('Doing 1\n\nSee  for details');
	await editor.evaluate((textarea:HTMLTextAreaElement) => textarea.setSelectionRange(13, 13));

	await insertTextFromApp(noteLink);

	assert.equal(await editor.inputValue(), `Doing 1\n\nSee ${noteLink} for details`);
	// The cursor is after the inserted text, so that the user can continue typing
	assert.ok(await editor.evaluate(textarea => document.activeElement === textarea));
	assert.equal(await editor.evaluate((textarea:HTMLTextAreaElement) => textarea.selectionStart), 13 + noteLink.length);

	await page.locator('.card .confirm-buttons .-confirm').click();
	await page.waitForTimeout(500);
	assert.ok((await lastSavedBody()).includes(`## Doing 1\n\nSee ${noteLink} for details`));
});

test('the text replaces the selected text', async () => {
	await openBoard();
	const editor = await startEditing(0);
	await editor.fill('Doing 1\n\nSee this note');
	await editor.evaluate((textarea:HTMLTextAreaElement) => textarea.setSelectionRange(13, 22));

	await insertTextFromApp(noteLink);

	assert.equal(await editor.inputValue(), `Doing 1\n\nSee ${noteLink}`);
});

test('when several cards are being edited, the text is inserted in the one that was focused last', async () => {
	await openBoard();
	const firstEditor = await startEditing(0);
	await firstEditor.fill('First card');
	const secondEditor = await startEditing(1);
	await secondEditor.fill('Second card');

	// The second card editor has the focus, then the user goes back to the first one
	await firstEditor.click();
	await firstEditor.evaluate((textarea:HTMLTextAreaElement) => textarea.setSelectionRange(textarea.value.length, textarea.value.length));

	await insertTextFromApp(' ' + noteLink);

	assert.equal(await firstEditor.inputValue(), `First card ${noteLink}`);
	assert.equal(await secondEditor.inputValue(), 'Second card');
});

test('the text is ignored when no card is being edited', async () => {
	await openBoard();

	// Edit a card, then cancel, so that its editor is gone
	const editor = await startEditing(0);
	await editor.fill('Doing 1 edited');
	await page.locator('.card .confirm-buttons .-cancel').click();
	await editor.waitFor({ state: 'detached' });

	await insertTextFromApp(noteLink);
	await page.waitForTimeout(300);

	assert.equal(await page.locator('textarea.note-editor').count(), 0);
	const titles = await page.locator('.stack').nth(1).locator('.card .title').allTextContents();
	assert.ok(!titles.some(t => t.includes('Target note')));
	assert.ok(!(await page.evaluate(() => window.__test.savedBodies.join('\n'))).includes('Target note'));
});
