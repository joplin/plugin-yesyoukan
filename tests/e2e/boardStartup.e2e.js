// Reproduces a mobile startup where the board note arrives after the first editor read.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright-core');

const harnessUrl = 'file://' + path.resolve(__dirname, 'harness.html');
let browser;

before(async () => {
	browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
});

after(async () => {
	if (browser) await browser.close();
});

const openBoard = async (startup) => {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true,
	});
	const page = await context.newPage();
	await page.goto(harnessUrl + '?startup=' + startup);
	await page.waitForFunction(() => !!window.__test.onMessageHandler);
	return { context, page };
};

const stackTitles = (page) => page.locator('.stack .stack-header h2.title').allTextContents();

const sendBoardUpdate = (page) => page.evaluate(() => window.__test.sendMessage({
	type: 'updateBoardFromNote',
	value: window.__test.boardNote,
}));

test('loads a board from the first note read', async () => {
	const { context, page } = await openBoard('normal');
	try {
		await page.waitForFunction(() => document.querySelectorAll('.stack').length === 4);
		assert.deepEqual(await stackTitles(page), ['Backlog', 'Doing', 'Review', 'Done']);
	} finally {
		await context.close();
	}
});

test('loads the board when the first note read is empty', async () => {
	const { context, page } = await openBoard('emptyRead');
	try {
		assert.deepEqual(await stackTitles(page), []);
		await sendBoardUpdate(page);
		await page.waitForFunction(() => document.querySelectorAll('.stack').length === 4);
		assert.deepEqual(await stackTitles(page), ['Backlog', 'Doing', 'Review', 'Done']);
	} finally {
		await context.close();
	}
});

test('accepts a valid read after an empty update for the same note', async () => {
	const { context, page } = await openBoard('delayedValidRead');
	try {
		await page.evaluate(() => window.__test.sendMessage({
			type: 'updateBoardFromNote',
			value: { id: window.__test.boardNote.id, body: '' },
		}));
		await page.evaluate(() => window.__test.resolveGetNote());
		await page.waitForFunction(() => document.querySelectorAll('.stack').length === 4);
		assert.deepEqual(await stackTitles(page), ['Backlog', 'Doing', 'Review', 'Done']);
	} finally {
		await context.close();
	}
});

test('does not replace a board update with an older pending read', async () => {
	const { context, page } = await openBoard('staleRead');
	try {
		await sendBoardUpdate(page);
		await page.waitForFunction(() => document.querySelectorAll('.stack').length === 4);
		await page.evaluate(() => window.__test.resolveGetNote());
		await page.waitForTimeout(150);
		assert.deepEqual(await stackTitles(page), ['Backlog', 'Doing', 'Review', 'Done']);
	} finally {
		await context.close();
	}
});

for (const startup of ['normal', 'emptyRead']) {
	test(`shows later Markdown edits to an already displayed board (${startup})`, async () => {
		const { context, page } = await openBoard(startup);
		try {
			if (startup === 'emptyRead') await sendBoardUpdate(page);
			await page.waitForFunction(() => document.querySelectorAll('.stack').length === 4);

			await page.evaluate(() => window.__test.sendMessage({
				type: 'updateBoardFromNote',
				value: {
					id: window.__test.boardNote.id,
					body: '# Edited in Markdown\n\n## Keep this card\n\nHand-edited content\n',
				},
			}));
			await page.waitForFunction(() => document.querySelectorAll('.stack').length === 1);
			assert.deepEqual(await stackTitles(page), ['Edited in Markdown']);

			await page.getByRole('button', { name: 'New stack' }).click();
			await page.waitForFunction(() => window.__test.savedBodies.some(body => body.includes('# New stack')));
			const savedBody = await page.evaluate(() => window.__test.savedBodies.at(-1));
			assert.ok(savedBody.includes('# Edited in Markdown'));
			assert.ok(savedBody.includes('Hand-edited content'));
			assert.ok(!savedBody.includes('# Backlog'));
		} finally {
			await context.close();
		}
	});
}
