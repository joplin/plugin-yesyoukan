// End-to-end tests for dragging cards when the board is filtered by tag (see issue #78). Some cards
// are hidden by the filter, and the dragged card must be the one that moves. Uses the same harness as
// touchScrolling.e2e.ts, with the "filtered" scenario of the mock.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Locator, type Page } from 'playwright-core';

const harnessUrl = new URL('harness.html', import.meta.url).href;

type Point = { x:number, y:number };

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
	await page.goto(harnessUrl + '?platform=desktop&scenario=filtered');
	// Wait for the tags to be loaded and the filter applied
	await page.waitForFunction(() => {
		const titles = Array.from(document.querySelectorAll('.card .title')).map(e => e.textContent!.trim());
		return titles.length === 2 && titles.every(t => t.startsWith('Tagged'));
	});
};

const getVisibleCardTitlesByStack = () => {
	return page.evaluate(() => {
		return Array.from(document.querySelectorAll('.stack')).map(stack => {
			return Array.from(stack.querySelectorAll('.card .title')).map(e => e.textContent!.trim());
		});
	});
};

// Returns the card titles of each stack in the last saved note body, including the hidden cards
const getSavedCardTitlesByStack = async () => {
	const body = await page.evaluate(() => window.__test.savedBodies[window.__test.savedBodies.length - 1]);
	const output:string[][] = [];
	for (const line of body.split('\n')) {
		if (line.startsWith('```kanban-settings')) break;
		if (line.startsWith('# ')) output.push([]);
		if (line.startsWith('## ')) output[output.length - 1].push(line.substring(3).replace(/^\[(.*?)\]\(.*\)$/, '$1'));
	}
	return output;
};

const centerOf = async (locator:Locator) => {
	const box = await locator.boundingBox();
	assert.ok(box, 'the element should be visible');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const getCard = (title:string) => page.locator('.card', { has: page.locator('.title', { hasText: new RegExp(`^${title}$`) }) });

const dragWithMouse = async (from:Point, to:Point) => {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 });
	await page.mouse.move(to.x, to.y, { steps: 20 });
	await page.mouse.up();
	await page.waitForTimeout(800);
};

test('dragging a card to another stack moves that card when other cards are filtered out', async () => {
	await openBoard();

	// Drop "Tagged 1" below "Tagged 2"
	const from = await centerOf(getCard('Tagged 1'));
	const target = await getCard('Tagged 2').boundingBox();
	assert.ok(target, 'the target card should be visible');
	await dragWithMouse(from, { x: target.x + target.width / 2, y: target.y + target.height + 20 });

	assert.deepEqual(await getVisibleCardTitlesByStack(), [[], ['Tagged 2', 'Tagged 1']]);

	// The hidden cards have not moved
	assert.deepEqual(await getSavedCardTitlesByStack(), [
		['Untagged 1', 'Untagged 2'],
		['Untagged 3', 'Tagged 2', 'Tagged 1'],
	]);
});

test('dragging a card above another one keeps the hidden cards in place', async () => {
	await openBoard();

	// Drop "Tagged 1" above "Tagged 2"
	const from = await centerOf(getCard('Tagged 1'));
	const target = await getCard('Tagged 2').boundingBox();
	assert.ok(target, 'the target card should be visible');
	await dragWithMouse(from, { x: target.x + target.width / 2, y: target.y + 5 });

	assert.deepEqual(await getVisibleCardTitlesByStack(), [[], ['Tagged 1', 'Tagged 2']]);
	assert.deepEqual(await getSavedCardTitlesByStack(), [
		['Untagged 1', 'Untagged 2'],
		['Untagged 3', 'Tagged 1', 'Tagged 2'],
	]);
});
