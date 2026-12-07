// Fake implementation of the `webviewApi` global that Joplin provides to plugin webviews. It serves
// a fixed board and records the note bodies that the board saves, so that tests can inspect them.

(function() {
	const makeStack = (title, cardCount, settingsLines = []) => {
		const lines = ['# ' + title, ''];
		if (settingsLines.length) lines.push('```stack-settings', ...settingsLines, '```', '');
		for (let i = 1; i <= cardCount; i++) {
			lines.push('## ' + title + ' ' + i);
			lines.push('');
			lines.push('Some body text for this card.');
			lines.push('A second line, so that the card takes some vertical space.');
			lines.push('');
		}
		return lines.join('\n');
	};

	const scenario = new URLSearchParams(location.search).get('scenario');
	const startup = new URLSearchParams(location.search).get('startup');
	// With `?stackColor=7`, the "Doing" stack has this background colour
	const stackColor = new URLSearchParams(location.search).get('stackColor');

	const defaultNoteBody = [
		makeStack('Backlog', 25),
		makeStack('Doing', 3, stackColor ? ['backgroundColor: ' + stackColor] : []),
		makeStack('Review', 2),
		makeStack('Done', 1),
		'```kanban-settings',
		'# Do not remove this block',
		'```',
		'',
	].join('\n');

	// With `?scenario=filtered`: a board filtered by the "urgent" tag, where the cards linked to the
	// "Tagged" notes are visible and the other cards are hidden
	const filteredNoteBody = [
		'# Backlog',
		'',
		'## Untagged 1',
		'',
		'## Untagged 2',
		'',
		'## [Tagged 1](:/a1000000000000000000000000000000)',
		'',
		'# Doing',
		'',
		'## Untagged 3',
		'',
		'## [Tagged 2](:/a2000000000000000000000000000000)',
		'',
		'```kanban-settings',
		'# Do not remove this block',
		'filters: {"tagIds":["c1000000000000000000000000000000"]}',
		'```',
		'',
	].join('\n');

	// With `?scenario=longCode`: a card with a code block that contains a very long line (see issue #99),
	// and cards with long words that cannot be wrapped at a space
	const longCodeNoteBody = [
		'# Backlog',
		'',
		'## Backlog 1',
		'',
		'See https://example.com/a/very/long/url/that/has/no/spaces/at/all/and/keeps/going/and/going/forever.html',
		'',
		'## Averyveryveryverylongtitlewithoutanyspacesthatdoesnotfitinthecard',
		'',
		'# Doing',
		'',
		'## Card with code',
		'',
		'```shell',
		'firewall-cmd --permanent --zone=example' + ' --add-rich-rule=\'rule family="ipv4" source address="10.0.0.100" drop\''.repeat(10),
		'```',
		'',
		'# Done',
		'',
		'## Done 1',
		'',
		'```kanban-settings',
		'# Do not remove this block',
		'```',
		'',
	].join('\n');

	// With `?scenario=tallCard`: a card with a long body, which is taller than the card maximum height
	const tallCardNoteBody = [
		'# Backlog',
		'',
		'## Tall card',
		'',
		...Array.from({ length: 60 }, (_, i) => 'Line ' + (i + 1) + '\n'),
		'## Short card',
		'',
		'```kanban-settings',
		'# Do not remove this block',
		'```',
		'',
	].join('\n');

	// With `?scenario=richContent`: a card with a table and a code block
	const richContentNoteBody = [
		'# Backlog',
		'',
		'## Rich card',
		'',
		'Some text',
		'',
		'<table><tr><th>Header</th></tr><tr><td>Cell</td></tr></table>',
		'',
		'```',
		'some code',
		'```',
		'',
		'```kanban-settings',
		'# Do not remove this block',
		'```',
		'',
	].join('\n');

	const noteBodies = {
		filtered: filteredNoteBody,
		longCode: longCodeNoteBody,
		tallCard: tallCardNoteBody,
		richContent: richContentNoteBody,
	};
	const noteBody = noteBodies[scenario] || defaultNoteBody;

	const note = { id: '0123456789abcdef0123456789abcdef', body: noteBody };

	const urgentTag = { id: 'c1000000000000000000000000000000', title: 'urgent' };
	const noteTags = {
		'a1000000000000000000000000000000': [urgentTag],
		'a2000000000000000000000000000000': [urgentTag],
	};

	// Other notes in the fake profile, which can be added to the board
	const otherNotes = [
		{ id: '11111111111111111111111111111111', title: 'Meeting notes', body: '' },
		{ id: '22222222222222222222222222222222', title: 'Shopping list', body: '' },
		{ id: '33333333333333333333333333333333', title: 'Meeting agenda', body: '' },
		{ id: 'a1000000000000000000000000000000', title: 'Tagged 1', body: '' },
		{ id: 'a2000000000000000000000000000000', title: 'Tagged 2', body: '' },
	];

	// Many notes with similar titles, to check that search results are capped
	for (let i = 1; i <= 150; i++) {
		otherNotes.push({ id: 'f' + i.toString(16).padStart(31, '0'), title: 'Project ' + i, body: '' });
	}

	const escapeHtml = (s) => s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');

	// Part of the note style that Joplin returns with the rendered Markdown: code blocks are
	// horizontally scrollable, and some elements have their own font
	const noteStyle = `
		pre.hljs { overflow-x: auto; }
		pre { font-family: monospace, monospace; }
		table td, th { font-family: 'Avenir Next', 'Avenir', 'Arial', sans-serif; }
	`;

	const renderResult = (html) => ({ html, pluginAssets: [], cssStrings: [noteStyle] });

	// Each line is a paragraph, and fenced code blocks are rendered like Joplin does
	const renderBody = (body) => {
		const output = [];
		let codeLines = null;
		for (const line of body.split('\n')) {
			if (line.startsWith('```')) {
				if (codeLines) {
					output.push('<pre class="hljs"><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
					codeLines = null;
				} else {
					codeLines = [];
				}
			} else if (codeLines) {
				codeLines.push(line);
			} else if (line.startsWith('<')) {
				// HTML is kept as it is, like in Markdown
				output.push(line);
			} else {
				output.push('<p>' + escapeHtml(line) + '</p>');
			}
		}
		return output.join('');
	};

	const settings = {
		stackWidth: 270,
		confirmKey: 'Enter',
		newlineKey: 'Shift+Enter',
		// Can be enabled with `?stackDynamicWidth=1`
		stackDynamicWidth: !!new URLSearchParams(location.search).get('stackDynamicWidth'),
		cardDoubleClickAction: 'openInBoard',
		cardDoubleClickAltAction: 'openInNote',
		autoArchiveDelayDays: 0,
		markAsCompletedLastStackCards: true,
		showCardBody: true,
		cardInsertLocation: 'bottom',
		showCardCounter: true,
		// Can be changed with `?cardMaxHeight=480`
		cardMaxHeight: Number(new URLSearchParams(location.search).get('cardMaxHeight') ?? 240),
	};

	const handlers = {
		isReady: () => null,
		getNote: () => {
			if (startup === 'emptyRead') return { ...note, body: '' };
			if (startup === 'staleRead' || startup === 'delayedValidRead') {
				return new Promise(resolve => {
					window.__test.resolveGetNote = () => resolve({
						...note,
						body: startup === 'staleRead' ? '# Previous board\n\n```kanban-settings\n```' : note.body,
					});
				});
			}
			return note;
		},
		getSettings: () => settings,
		// The app "Viewer font size" setting (mobile only) can be set with `?viewerFontSize=12`
		getAppSettings: () => ({
			dateFormat: 'DD/MM/YYYY',
			timeFormat: 'HH:mm',
			viewerFontSize: Number(new URLSearchParams(location.search).get('viewerFontSize')) || null,
			// The app "Viewer and Rich Text Editor font family" setting (desktop only) can be set with
			// `?viewerFontFamily=Courier New`
			viewerFontFamily: new URLSearchParams(location.search).get('viewerFontFamily') || '',
		}),
		// Tests set `window.__test.darkColors` when they switch to a dark theme
		shouldUseDarkColors: () => !!window.__test.darkColors,
		getPluginAssetDir: () => '',
		getTags: (noteIds) => {
			const output = {};
			for (const noteId of noteIds) output[noteId] = noteTags[noteId] || [];
			return output;
		},
		getNotes: (noteIds) => otherNotes.filter(n => noteIds.includes(n.id)),
		// Very rough equivalent of the Joplin search: every word must be a prefix of a word in the title.
		// Tests can set `window.__test.searchError` to simulate a failure.
		searchNotes: (query) => {
			if (window.__test.searchError) throw new Error(window.__test.searchError);
			const words = (query || '').toLowerCase().split(/\s+/).filter(w => !!w);
			return otherNotes
				.filter(n => {
					const titleWords = n.title.toLowerCase().split(/\s+/);
					return words.every(w => titleWords.some(tw => tw.startsWith(w)));
				})
				.map(n => ({ id: n.id, title: n.title }));
		},
		// Simulates the user picking a note in the GotoAnything dialog (desktop only). Tests set
		// `window.__test.gotoAnythingNoteId` to choose which note is picked.
		pickNoteWithGotoAnything: () => window.__test.gotoAnythingNoteId,
		// Includes the current board, which the board UI should not offer as a target
		getBoards: () => [
			{ id: note.id, title: 'Current board' },
			{ id: 'b1000000000000000000000000000000', title: 'Personal board' },
			{ id: 'b2000000000000000000000000000000', title: 'Work board' },
		],
		// Records the moved cards. Tests can set `window.__test.moveCardToBoardError` to simulate a
		// failure.
		moveCardToBoard: (value) => {
			if (window.__test.moveCardToBoardError) throw new Error(window.__test.moveCardToBoardError);
			window.__test.movedCards.push(value);
			return null;
		},
		renderBodies: (value) => {
			const cards = JSON.parse(value);
			const output = {};
			for (const [cardId, card] of Object.entries(cards)) {
				output[cardId] = {
					title: renderResult(escapeHtml(card.cardTitle)),
					body: renderResult(renderBody(card.cardBody)),
					noteExists: card.source === 'note' && otherNotes.some(n => n.id === card.noteId),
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
		boardNote: note,
		savedBodies: [],
		gotoAnythingNoteId: null,
		darkColors: false,
		movedCards: [],
		moveCardToBoardError: null,
		searchError: null,
		unhandledMessages: [],
		// Sends a message to the board, as the plugin does with `editors.postMessage`
		sendMessage: (message) => {
			if (!window.__test.onMessageHandler) throw new Error('The board has not registered a message handler');
			return window.__test.onMessageHandler({ message });
		},
		onMessageHandler: null,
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
		// Like Joplin, only the last registered handler receives the messages
		onMessage: (handler) => {
			window.__test.onMessageHandler = handler;
		},
		menuPopupFromTemplate: () => {},
	};
})();
