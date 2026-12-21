// End-to-end tests for renaming a stack (see issue #112). The new title used to be saved only when
// pressing Enter, so clicking somewhere else left it in the field, unsaved, and it was lost the next
// time the board was loaded from the note. Uses the same harness as touchScrolling.e2e.ts.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright-core';

const harnessUrl = new URL('harness.html', import.meta.url).href;

type Platform = 'desktop'|'mobile';
type Point = { x:number, y:number };

let browser:Browser;
let page:Page;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (platform:Platform) => {
	if (page) await page.context().close();

	const isMobile = platform === 'mobile';
	const context = await browser.newContext({
		viewport: { width: 1280, height: 1000 },
		isMobile,
		hasTouch: isMobile,
	});
	page = await context.newPage();
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=' + platform);
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

const doingStack = () => page.locator('.stack').nth(1);
const titleField = () => doingStack().locator('input.titleedit');

// Opens the title field of the "Doing" stack from the stack menu, and types a new title
const startRenaming = async (newTitle:string, platform:Platform = 'desktop') => {
	const kebabButton = doingStack().locator('.stack-header button').last();
	const menuItem = page.getByRole('menuitem', { name: 'Edit' });
	if (platform === 'mobile') {
		await kebabButton.tap();
		await menuItem.tap();
	} else {
		await kebabButton.click();
		await menuItem.click();
	}
	await titleField().waitFor();
	await page.waitForTimeout(300);
	await titleField().fill(newTitle);
};

const getStackTitles = () => page.locator('.stack-header .title').allTextContents();

// The stack titles in the last note body saved by the board
const getSavedStackTitles = () => page.evaluate(() => {
	const bodies = window.__test.savedBodies;
	if (!bodies.length) return [];
	return bodies[bodies.length - 1].split('\n').filter(l => l.startsWith('# ') && l !== '# Do not remove this block').map(l => l.substring(2));
});

// Loads the board again from the last saved note body, as happens when the note is changed
// elsewhere, for example by sync
const reloadBoardFromNote = async () => {
	await page.evaluate(async () => {
		const bodies = window.__test.savedBodies;
		const body = bodies[bodies.length - 1].replace('## Done 1', '## Done 1 (changed)');
		await window.__test.sendMessage({ type: 'updateBoardFromNote', value: { id: '0123456789abcdef0123456789abcdef', body } });
	});
	await page.waitForTimeout(400);
};

test('the title field stays open after choosing Edit in the stack menu', async () => {
	await openBoard('desktop');
	await startRenaming('Renamed');
	await page.waitForTimeout(500);

	assert.equal(await titleField().count(), 1);
	assert.equal(await titleField().evaluate(input => document.activeElement === input), true);
});

test('desktop: clicking somewhere else saves the new title', async () => {
	await openBoard('desktop');
	await startRenaming('Renamed');

	await page.locator('.stack').nth(2).locator('.card').first().click();
	await page.waitForTimeout(400);

	assert.equal(await titleField().count(), 0);
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);
	assert.deepEqual(await getSavedStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);

	await reloadBoardFromNote();
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);
});

test('mobile: tapping somewhere else saves the new title', async () => {
	await openBoard('mobile');
	await startRenaming('Renamed', 'mobile');

	await page.locator('.stack').nth(2).locator('.card').first().tap();
	await page.waitForTimeout(400);

	assert.equal(await titleField().count(), 0);
	assert.deepEqual(await getSavedStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);

	await reloadBoardFromNote();
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);
});

test('mobile: scrolling a stack keeps the title field open', async () => {
	await openBoard('mobile');
	await startRenaming('Renamed', 'mobile');

	// Swipes up on a card of the Backlog stack, with real touch events
	const cdp = await page.context().newCDPSession(page);
	const sendTouch = (type:'touchStart'|'touchMove'|'touchEnd', point:Point|null) => cdp.send('Input.dispatchTouchEvent', {
		type,
		touchPoints: point ? [{ x: point.x, y: point.y }] : [],
	});
	const box = await page.locator('.stack').nth(0).locator('.card').nth(3).boundingBox();
	assert.ok(box, 'the card should be visible');
	const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await sendTouch('touchStart', from);
	for (let i = 1; i <= 10; i++) {
		await sendTouch('touchMove', { x: from.x, y: from.y - 30 * i });
		await page.waitForTimeout(20);
	}
	await sendTouch('touchEnd', null);
	await page.waitForTimeout(800);

	const scrollTop = await page.locator('.stack').nth(0).locator('.droppablewrapper').evaluate(e => e.scrollTop);
	assert.ok(scrollTop > 0, 'the stack should have scrolled');
	assert.equal(await titleField().inputValue(), 'Renamed');
});

test('pressing Enter saves the new title, as a single change that can be undone', async () => {
	await openBoard('desktop');
	await startRenaming('Renamed');

	await titleField().press('Enter');
	await page.waitForTimeout(400);
	assert.deepEqual(await getSavedStackTitles(), ['Backlog', 'Renamed', 'Review', 'Done']);

	await page.getByRole('button', { name: 'Undo' }).click();
	await page.waitForTimeout(400);
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Doing', 'Review', 'Done']);
});

test('clicking the Cancel button discards the new title', async () => {
	await openBoard('desktop');
	await startRenaming('Renamed');

	await doingStack().locator('.confirm-buttons .-cancel').click();
	await page.waitForTimeout(400);

	assert.equal(await titleField().count(), 0);
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Doing', 'Review', 'Done']);
	assert.ok(!(await getSavedStackTitles()).includes('Renamed'));
});

test('pressing Escape discards the new title', async () => {
	await openBoard('desktop');
	await startRenaming('Renamed');

	await titleField().press('Escape');
	await page.waitForTimeout(400);

	assert.equal(await titleField().count(), 0);
	assert.deepEqual(await getStackTitles(), ['Backlog', 'Doing', 'Review', 'Done']);
	assert.ok(!(await getSavedStackTitles()).includes('Renamed'));
});

// A stack saved with an empty title would not be parsed as a stack, and its cards would be moved to
// the previous stack the next time the board is loaded from the note
test('an empty title is not saved, so that the stack is kept', async () => {
	await openBoard('desktop');
	await startRenaming('   ');

	await titleField().press('Enter');
	await page.waitForTimeout(400);
	await reloadBoardFromNote();

	assert.deepEqual(await getStackTitles(), ['Backlog', 'Doing', 'Review', 'Done']);
	assert.equal(await doingStack().locator('.card').count(), 3);
});
