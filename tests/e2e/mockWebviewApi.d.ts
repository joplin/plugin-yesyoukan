// Types of the `window.__test` object that mockWebviewApi.js adds to the harness page. The tests use it,
// in the functions that they run in the page, to inspect and control the fake `webviewApi`. Keep it in
// sync with mockWebviewApi.js.

// The value of a "moveCardToBoard" message, as sent by the board
interface MockMovedCard {
	targetNoteId: string;
	stackTitle: string;
	card: {
		title: string;
		body: string;
	};
}

interface MockWebviewApiTestState {
	// The note bodies saved by the board, oldest first
	savedBodies: string[];
	// The note that the user picks in the GotoAnything dialog (desktop only)
	gotoAnythingNoteId: string|null;
	// Whether the app uses a dark theme
	darkColors: boolean;
	movedCards: MockMovedCard[];
	// When set, "moveCardToBoard" messages fail with this error message
	moveCardToBoardError: string|null;
	// When set, "searchNotes" messages fail with this error message
	searchError: string|null;
	// The types of the messages that the mock does not handle
	unhandledMessages: string[];
	// Sends a message to the board, as the plugin does with `editors.postMessage`
	sendMessage: (message:{ type:string, value:unknown }) => unknown;
	onMessageHandler: ((event:{ message:unknown }) => unknown)|null;
}

interface Window {
	__test: MockWebviewApiTestState;
}
