// End-to-end tests for editing a card on a touch screen (see issue #72), where the Save and Cancel
// buttons must be large enough to be tapped reliably. Uses the same harness as touchScrolling.e2e.js.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright-core');

const harnessUrl = 'file://' + path.resolve(__dirname, 'harness.html');

let browser;
let page;
let dialogs;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (platform) => {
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

	// Tests set `page.acceptDialogs` to choose how the "changes will be lost" confirmation is answered
	dialogs = [];
	page.acceptDialogs = false;
	page.on('dialog', async dialog => {
		dialogs.push(dialog.message());
		if (page.acceptDialogs) {
			await dialog.accept();
		} else {
			await dialog.dismiss();
		}
	});

	await page.goto(harnessUrl + '?platform=' + platform);
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title').textContent);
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
	await editor().evaluate(textarea => {
		textarea.value = textarea.value.replace('Doing 1', 'Doing 1 EDITED');
	});
};

const getDoingCardTitles = () => page.locator('.stack').nth(1).locator('.card .title').allTextContents();

test('mobile: the editor buttons are large enough to be tapped and far apart', async () => {
	await openBoard('mobile');
	await startEditing();

	const save = await saveButton().boundingBox();
	const cancel = await cancelButton().boundingBox();

	assert.ok(save.height >= 44, `Save button is too small: ${save.height}px`);
	assert.ok(cancel.height >= 44, `Cancel button is too small: ${cancel.height}px`);
	assert.ok(save.width >= 44 && cancel.width >= 44);
	assert.ok(save.x - (cancel.x + cancel.width) >= 8, 'buttons should be well separated');
	assert.equal((await saveButton().textContent()).trim(), 'Save');
	assert.equal((await cancelButton().textContent()).trim(), 'Cancel');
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
	page.acceptDialogs = true;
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

test('desktop: the editor buttons are small icons', async () => {
	await openBoard('desktop');
	const card = page.locator('.stack').nth(1).locator('.card').first();
	await card.locator('.kebab-button-wrapper button').click();
	await page.getByRole('menuitem', { name: 'Edit' }).click();
	await editor().waitFor();

	const save = await saveButton().boundingBox();
	assert.ok(save.height < 30, `Save button should be small on desktop: ${save.height}px`);
	assert.equal((await saveButton().textContent()).trim(), '');
});
