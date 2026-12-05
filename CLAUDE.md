# YesYouKan

## Testing

- Unit tests: `npm test` (Jest, `src/**/*.test.ts`).
- `src/utils/processRenderedCards.realRenderer.test.ts` renders cards with Joplin's real Markdown renderer, loaded
  from a built Joplin repository (`../joplin` by default, or `JOPLIN_REPO_DIR`). It is skipped if not found. Card
  rendering batches all the cards into one Markdown document, so changes there should be checked against the real
  renderer, not only against the fake HTML used by `processRenderedCards.test.ts`.
- End-to-end tests: `npm run test:e2e`. They build `dist/panel.js`, then load it in
  `tests/e2e/harness.html` with a fake `webviewApi` (`tests/e2e/mockWebviewApi.js`), and drive it with
  Playwright in headless Chromium. Use these to test touch/mobile behaviour without a device: touch
  events are sent through Chromium's real input pipeline via CDP `Input.dispatchTouchEvent`.
- The e2e tests need Playwright's own browser: `npx playwright-core install chromium-headless-shell`.
  Never point them at a locally installed Chrome.
- To debug the board in the harness, build an unminified bundle with
  `npx webpack --env joplin-plugin-config=buildExtraScripts --mode development` to get readable stack traces
  and React warnings.
- If the board UI starts sending a new `webviewApi` message type, add a handler to the mock; unknown
  types are recorded in `window.__test.unhandledMessages`.

## Drag and drop

- `@hello-pangea/dnd` is patched with patch-package (`patches/`, applied by `postinstall`) to raise the
  touch long-press delay from 120ms to 500ms. The original delay made touch scrolling nearly
  impossible, because cards and stack headers are all drag handles (#58). When upgrading the
  library, regenerate the patch and keep the "pause then swipe scrolls" e2e tests passing.
