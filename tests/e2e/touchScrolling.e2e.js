// End-to-end tests for touch interaction on mobile (see issue #58). They load the real board UI in
// a headless Chromium with touch emulation (close to the Android WebView used by the mobile app)
// and send real touch events through Chromium's input pipeline.
//
// Run with `npm run test:e2e`. Requires the Playwright browser: `npx playwright-core install chromium-headless-shell`

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright-core');

const harnessUrl = 'file://' + path.resolve(__dirname, 'harness.html');

let browser;
let page;
let cdp;

before(async () => {
	browser = await chromium.launch();
});

after(async () => {
	if (browser) await browser.close();
});

const touchContextOptions = {
	// Roughly a 10" tablet in portrait mode
	viewport: { width: 800, height: 1000 },
	deviceScaleFactor: 2,
	isMobile: true,
	hasTouch: true,
};

const openBoard = async (contextOptions) => {
	if (page) await page.context().close();

	const context = await browser.newContext(contextOptions);
	page = await context.newPage();
	page.on('pageerror', error => { throw error; });
	cdp = await context.newCDPSession(page);
	await page.goto(harnessUrl);
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title').textContent);
};

beforeEach(async () => {
	await openBoard(touchContextOptions);
});

const sendTouch = (type, point) => {
	return cdp.send('Input.dispatchTouchEvent', {
		type,
		touchPoints: point ? [{ x: point.x, y: point.y }] : [],
	});
};

// Simulates a finger touching the screen at `from`, staying still for `holdMs`, then moving to `to`
// and lifting.
const swipe = async (from, to, options) => {
	const { holdMs = 0, durationMs = 300, steps = 15 } = options;

	await sendTouch('touchStart', from);
	if (holdMs) await page.waitForTimeout(holdMs);

	for (let i = 1; i <= steps; i++) {
		await sendTouch('touchMove', {
			x: from.x + (to.x - from.x) * i / steps,
			y: from.y + (to.y - from.y) * i / steps,
		});
		await page.waitForTimeout(durationMs / steps);
	}

	await sendTouch('touchEnd', null);

	// Let any scroll momentum or drop animation settle
	await page.waitForTimeout(800);
};

const getCardTitlesByStack = () => {
	return page.evaluate(() => {
		return Array.from(document.querySelectorAll('.stack')).map(stack => {
			return Array.from(stack.querySelectorAll('.card .title')).map(e => e.textContent.trim());
		});
	});
};

const getStackScrollTop = (stackIndex) => {
	return page.evaluate((index) => {
		return document.querySelectorAll('.stack > .droppablewrapper')[index].scrollTop;
	}, stackIndex);
};

const getBoardScrollLeft = () => {
	return page.evaluate(() => document.querySelector('.stacks').scrollLeft);
};

const centerOf = async (locator) => {
	const box = await locator.boundingBox();
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const getCard = (title) => page.locator('.card', { has: page.locator('.title', { hasText: new RegExp(`^${title}$`) }) });

test('a quick vertical flick on a card scrolls the stack', async () => {
	const before = await getCardTitlesByStack();
	const from = await centerOf(getCard('Backlog 5'));

	await swipe(from, { x: from.x, y: from.y - 400 }, { holdMs: 0, durationMs: 150 });

	assert.ok(await getStackScrollTop(0) > 100, 'stack should have scrolled');
	assert.deepEqual(await getCardTitlesByStack(), before, 'no card should have moved');
});

test('touching a card, pausing briefly, then swiping vertically scrolls the stack', async () => {
	const before = await getCardTitlesByStack();
	const from = await centerOf(getCard('Backlog 5'));

	await swipe(from, { x: from.x, y: from.y - 400 }, { holdMs: 250 });

	assert.ok(await getStackScrollTop(0) > 100, 'stack should have scrolled');
	assert.deepEqual(await getCardTitlesByStack(), before, 'no card should have moved');
});

test('touching a card, pausing briefly, then swiping horizontally scrolls the board', async () => {
	const before = await getCardTitlesByStack();
	const from = await centerOf(getCard('Doing 2'));

	await swipe(from, { x: from.x - 300, y: from.y }, { holdMs: 250 });

	assert.ok(await getBoardScrollLeft() > 100, 'board should have scrolled');
	assert.deepEqual(await getCardTitlesByStack(), before, 'no card should have moved');
});

test('touching a stack header, pausing briefly, then swiping horizontally scrolls the board', async () => {
	const before = await getCardTitlesByStack();
	const from = await centerOf(page.locator('.stack-header').nth(1));

	await swipe(from, { x: from.x - 300, y: from.y }, { holdMs: 250 });

	assert.ok(await getBoardScrollLeft() > 100, 'board should have scrolled');
	assert.deepEqual(await getCardTitlesByStack(), before, 'no stack or card should have moved');
});

test('long-pressing a card then moving it drags it to another stack', async () => {
	const from = await centerOf(getCard('Backlog 1'));
	const to = await centerOf(getCard('Doing 1'));

	await swipe(from, to, { holdMs: 1000, durationMs: 600, steps: 30 });

	const after = await getCardTitlesByStack();
	assert.ok(!after[0].includes('Backlog 1'), 'card should have left its stack');
	assert.ok(after[1].includes('Backlog 1'), 'card should be in the target stack');
});

test('long-pressing a stack header then moving it reorders the stacks', async () => {
	const from = await centerOf(page.locator('.stack-header').nth(1));
	const to = await centerOf(page.locator('.stack-header').nth(0));

	await swipe(from, { x: to.x - 50, y: to.y }, { holdMs: 1000, durationMs: 600, steps: 30 });

	const stackTitles = await page.locator('.stack-header .title').allTextContents();
	assert.deepEqual(stackTitles, ['Doing', 'Backlog', 'Review', 'Done']);
});

test('dragging a card with the mouse still works on desktop', async () => {
	await openBoard({ viewport: { width: 1280, height: 1000 } });

	const from = await centerOf(getCard('Backlog 1'));
	const to = await centerOf(getCard('Doing 1'));

	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 });
	await page.mouse.move(to.x, to.y, { steps: 20 });
	await page.mouse.up();
	await page.waitForTimeout(800);

	const after = await getCardTitlesByStack();
	assert.ok(!after[0].includes('Backlog 1'), 'card should have left its stack');
	assert.ok(after[1].includes('Backlog 1'), 'card should be in the target stack');
});
