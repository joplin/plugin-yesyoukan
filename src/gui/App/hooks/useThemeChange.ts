import { useEffect, useState } from "react";

// The theme is identified by its main colours, so that a change of theme can be detected
const readThemeKey = () => {
	const style = getComputedStyle(document.documentElement);
	return [
		style.getPropertyValue('--joplin-background-color').trim(),
		style.getPropertyValue('--joplin-color').trim(),
	].join(' ');
};

// Returns a key that changes whenever the app theme changes (for example when switching to dark
// mode). The app updates the `--joplin-*` CSS variables of the webview, but there is no event for
// it, so the hook watches for the theme stylesheet being replaced:
//
// - On mobile, a <style> element is added to <body>
// - On desktop, a <link> element is added to <head>, and the variables change once it has loaded
//
// Only the direct children of <head> and <body> are watched, so that the board own rendering does
// not trigger any check.
export default () => {
	const [themeKey, setThemeKey] = useState(readThemeKey);

	useEffect(() => {
		const check = () => {
			setThemeKey(readThemeKey());
		};

		const observer = new MutationObserver((mutations) => {
			for (const mutation of mutations) {
				for (const node of Array.from(mutation.addedNodes)) {
					if (node instanceof HTMLLinkElement) node.addEventListener('load', check, { once: true });
				}
			}
			check();
		});

		observer.observe(document.head, { childList: true });
		observer.observe(document.body, { childList: true });

		return () => {
			observer.disconnect();
		};
	}, []);

	return themeKey;
}
