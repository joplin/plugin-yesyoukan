// Fake implementation of the `webviewApi` global that Joplin provides to plugin webviews. It serves
// a fixed board and records the note bodies that the board saves, so that tests can inspect them.

(function() {
	const makeStack = (title, cardCount) => {
		const lines = ['# ' + title, ''];
		for (let i = 1; i <= cardCount; i++) {
			lines.push('## ' + title + ' ' + i);
			lines.push('');
			lines.push('Some body text for this card.');
			lines.push('A second line, so that the card takes some vertical space.');
			lines.push('');
		}
		return lines.join('\n');
	};

	const noteBody = [
		makeStack('Backlog', 25),
		makeStack('Doing', 3),
		makeStack('Review', 2),
		makeStack('Done', 1),
		'```kanban-settings',
		'# Do not remove this block',
		'```',
		'',
	].join('\n');

	const note = { id: '0123456789abcdef0123456789abcdef', body: noteBody };

	const escapeHtml = (s) => s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');

	const renderResult = (html) => ({ html, pluginAssets: [], cssStrings: [] });

	const settings = {
		stackWidth: 270,
		confirmKey: 'Enter',
		newlineKey: 'Shift+Enter',
		stackDynamicWidth: false,
		cardDoubleClickAction: 'openInBoard',
		cardDoubleClickAltAction: 'openInNote',
		autoArchiveDelayDays: 0,
		markAsCompletedLastStackCards: true,
		showCardBody: true,
		cardInsertLocation: 'bottom',
		showCardCounter: true,
	};

	const handlers = {
		isReady: () => null,
		getNote: () => note,
		getSettings: () => settings,
		getAppSettings: () => ({ dateFormat: 'DD/MM/YYYY', timeFormat: 'HH:mm' }),
		shouldUseDarkColors: () => false,
		getPluginAssetDir: () => '',
		getTags: () => ({}),
		getNotes: () => [],
		renderBodies: (value) => {
			const cards = JSON.parse(value);
			const output = {};
			for (const [cardId, card] of Object.entries(cards)) {
				const bodyHtml = card.cardBody
					.split('\n')
					.map(line => '<p>' + escapeHtml(line) + '</p>')
					.join('');
				output[cardId] = {
					title: renderResult(escapeHtml(card.cardTitle)),
					body: renderResult(bodyHtml),
					noteExists: false,
					todo_due: 0,
					todo_completed: 0,
					is_todo: 0,
					deleted_time: 0,
				};
			}
			return output;
		},
		updateNoteFromBoard: (value) => {
			window.__test.savedBodies.push(value.body);
			return null;
		},
	};

	// The webpack bundle ends with `exports.default = ...`, which expects the global that Joplin
	// webviews provide
	window.exports = {};

	window.__test = {
		savedBodies: [],
		unhandledMessages: [],
	};

	window.webviewApi = {
		postMessage: async (message) => {
			const handler = handlers[message.type];
			if (!handler) {
				window.__test.unhandledMessages.push(message.type);
				return null;
			}
			return handler(message.value);
		},
		onMessage: () => {},
		menuPopupFromTemplate: () => {},
	};
})();
