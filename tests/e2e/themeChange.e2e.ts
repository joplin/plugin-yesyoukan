// End-to-end tests for switching the app theme while the board is open (see issue #83). The app
// updates the `--joplin-*` CSS variables of the webview, and the parts of the board that are not
// styled directly with these variables must follow. Uses the same harness as touchScrolling.e2e.ts.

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

const darkThemeCss = ':root { --joplin-color: #dddddd; --joplin-background-color: #1d2024; --joplin-background-color3: #2b2f36; --joplin-divider-color: #555555; --joplin-selected-color: #3a3f47; }';

// Same colours, as returned by getComputedStyle
const darkBackgroundColor = 'rgb(29, 32, 36)';
const lightStackColor7 = 'rgb(173, 216, 230)'; // #add8e6
const darkStackColor7 = 'rgb(43, 76, 92)'; // #2b4c5c

const openBoard = async (platform:'desktop'|'mobile') => {
	if (page) await page.context().close();
	page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
	page.on('pageerror', error => { throw error; });
	await page.goto(harnessUrl + '?platform=' + platform + '&stackColor=7');
	await page.waitForFunction(() => document.querySelectorAll('.card .title').length === 31 && !!document.querySelector('.card .title')?.textContent);
};

// Like the mobile app, which adds a <style> element to the body
const switchToDarkThemeLikeMobile = async () => {
	await page.evaluate((css) => {
		window.__test.darkColors = true;
		const style = document.createElement('style');
		style.textContent = css;
		document.body.appendChild(style);
	}, darkThemeCss);
};

// Like the desktop app, which adds a <link> element to the head, whose stylesheet loads asynchronously
const switchToDarkThemeLikeDesktop = async () => {
	await page.evaluate((css) => {
		window.__test.darkColors = true;
		const link = document.createElement('link');
		link.rel = 'stylesheet';
		link.href = 'data:text/css,' + encodeURIComponent(css);
		document.head.appendChild(link);
	}, darkThemeCss);
};

const getStackBackgroundColor = () => {
	return page.evaluate(() => getComputedStyle(document.querySelectorAll('.stack')[1]).backgroundColor);
};

const getMenuBackgroundColor = async () => {
	await page.locator('.stack').nth(1).locator('.stack-header button').last().click();
	const paper = page.locator('.MuiPopover-paper');
	await paper.waitFor();
	const color = await paper.evaluate(e => getComputedStyle(e).backgroundColor);
	await page.keyboard.press('Escape');
	return color;
};

for (const [platform, switchToDarkTheme] of [['mobile', switchToDarkThemeLikeMobile], ['desktop', switchToDarkThemeLikeDesktop]] as const) {
	test(`${platform}: switching to a dark theme updates the stack colours and the menus`, async () => {
		await openBoard(platform);
		assert.equal(await getStackBackgroundColor(), lightStackColor7);

		await switchToDarkTheme();

		// Let the stack background colour transition finish
		await page.waitForTimeout(800);

		assert.equal(await getStackBackgroundColor(), darkStackColor7);
		assert.equal(await getMenuBackgroundColor(), darkBackgroundColor);
	});
}
