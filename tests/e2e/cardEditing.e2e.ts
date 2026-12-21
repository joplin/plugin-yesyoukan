// End-to-end tests for editing a card on a touch screen (see issue #72), where the Save and Cancel
// buttons must be large enough to be tapped reliably. Uses the same harness as touchScrolling.e2e.ts.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Locator, type Page } from 'playwright-core';

const harnessUrl = new URL('harness.html', import.meta.url).href;

let browser:Browser;
let page:Page;
let dialogs:string[];
// Tests set it to choose how the "changes will be lost" confirmation is answered
let acceptDialogs:boolean;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (platform:'desktop'|'mobile') => {
	if (page) await page.context().close();

	const isMobile = platform === 'mobile';
	const context = await browser.newContext({
		viewport: { width: 800, height: 1000 },
		deviceScaleFactor: 2,
		isMobile,
		hasTouch: isMobile,
	});
	page = await context.newPage();
	page.on('pageerror', error => { throw error; });

	dialogs = [];
	acceptDialogs = false;
	page.on('dialog', async dialog => {
		dialogs.push(dialog.message());
		if (acceptDialogs) {
			await dialog.accept();
		} else {
			await dialog.dismiss();
		}
	});

	await page.goto(harnessUrl + '?platform=' + platform);
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

const editor = () => page.locator('textarea.note-editor');
const saveButton = () => page.locator('.card .confirm-buttons .-confirm');
const cancelButton = () => page.locator('.card .confirm-buttons .-cancel');

// Starts editing the first card of the "Doing" stack and changes its title
const startEditing = async () => {
	const card = page.locator('.stack').nth(1).locator('.card').first();
	await card.locator('.kebab-button-wrapper button').tap();
	await page.getByRole('menuitem', { name: 'Edit' }).tap();
	await editor().waitFor();
	await page.waitForTimeout(300);
	await editor().evaluate((textarea:HTMLTextAreaElement) => {
		textarea.value = textarea.value.replace('Doing 1', 'Doing 1 EDITED');
	});
};

const getDoingCardTitles = () => page.locator('.stack').nth(1).locator('.card .title').allTextContents();

test('mobile: the editor buttons are large enough to be tapped and far apart', async () => {
	await openBoard('mobile');
	await startEditing();

	const save = await saveButton().boundingBox();
	const cancel = await cancelButton().boundingBox();
	assert.ok(save && cancel, 'the editor buttons should be visible');

	assert.ok(save.height >= 44, `Save button is too small: ${save.height}px`);
	assert.ok(cancel.height >= 44, `Cancel button is too small: ${cancel.height}px`);
	assert.ok(save.width >= 44 && cancel.width >= 44);
	assert.ok(save.x - (cancel.x + cancel.width) >= 8, 'buttons should be well separated');
	assert.equal((await saveButton().textContent())?.trim(), 'Save');
	assert.equal((await cancelButton().textContent())?.trim(), 'Cancel');
});

test('mobile: tapping Save saves the changes', async () => {
	await openBoard('mobile');
	await startEditing();

	await saveButton().tap();
	await editor().waitFor({ state: 'detached' });
	await page.waitForTimeout(400);

	assert.equal((await getDoingCardTitles())[0], 'Doing 1 EDITED');
	assert.deepEqual(dialogs, []);
});

test('mobile: tapping Cancel asks for confirmation before discarding the changes', async () => {
	await openBoard('mobile');
	await startEditing();

	// Answering "no" keeps the editor open with the changes
	await cancelButton().tap();
	await page.waitForTimeout(300);
	assert.equal(dialogs.length, 1);
	assert.match(await editor().inputValue(), /Doing 1 EDITED/);

	// Answering "yes" discards them
	acceptDialogs = true;
	await cancelButton().tap();
	await editor().waitFor({ state: 'detached' });
	assert.equal((await getDoingCardTitles())[0], 'Doing 1');
});

test('mobile: tapping outside the editor keeps the changes', async () => {
	await openBoard('mobile');
	await startEditing();

	await page.locator('.stack').nth(0).locator('.card').nth(1).tap();
	await page.locator('.stack').nth(2).locator('.stack-header .title').tap();
	await page.waitForTimeout(400);

	assert.match(await editor().inputValue(), /Doing 1 EDITED/);
	assert.deepEqual(dialogs, []);
});

// Whether the element is entirely within the visible part of its stack and of the viewport
const isFullyVisible = (locator:Locator) => locator.evaluate(element => {
	const rect = element.getBoundingClientRect();
	const stackRect = element.closest('.droppablewrapper')!.getBoundingClientRect();
	return rect.top >= Math.max(stackRect.top, 0) && rect.bottom <= Math.min(stackRect.bottom, window.visualViewport!.height);
});

test('mobile: the editor buttons stay visible when the keyboard opens in a stack that overflows (issue #110)', async () => {
	await openBoard('mobile');

	// The Backlog stack has more cards than fit on screen, so the new card is added below the fold
	await page.locator('.stack').nth(0).locator('.stack-header').getByRole('button', { name: 'Add card' }).tap();
	await editor().waitFor();
	await page.waitForTimeout(300);

	// The keyboard opening makes the viewport shorter. It is opened, closed and opened again.
	for (const height of [450, 1000, 450]) {
		await page.setViewportSize({ width: 800, height });
		await page.waitForTimeout(300);

		assert.ok(await isFullyVisible(editor()), `editor should be visible at height ${height}`);
		assert.ok(await isFullyVisible(saveButton()), `Save button should be visible at height ${height}`);
		assert.ok(await isFullyVisible(cancelButton()), `Cancel button should be visible at height ${height}`);
	}
});

test('desktop: the editor buttons are small icons', async () => {
	await openBoard('desktop');
	const card = page.locator('.stack').nth(1).locator('.card').first();
	await card.locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Edit' }).click();
	await editor().waitFor();

	const save = await saveButton().boundingBox();
	assert.ok(save, 'the Save button should be visible');
	assert.ok(save.height < 30, `Save button should be small on desktop: ${save.height}px`);
	assert.equal((await saveButton().textContent())?.trim(), '');
});
