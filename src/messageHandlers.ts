import Logger from "@joplin/utils/Logger";
import { AppSettings, CardInsertLocation, CardToRender, IpcMessage, IpcMessageType, Note, NoteSearchResult, RenderedCard, RenderResult, maxNoteSearchResults, pluginSettingItems } from "./utils/types";
import joplin from "api";
import { boardsEqual, noteIsBoard, parseAsNoteLink, parseNote, serializeBoard } from "./utils/noteParser";
import { addCardToBoard, MovedCard } from "./utils/moveCard";
import { getNotesTags } from "./utils/tags";
import { saveLastStackAddedDates } from "./autoArchiveSettings";
import { msleep } from "./utils/time";
import processRenderedCards from "./utils/processRenderedCards";
import { toggleCheckbox } from "./utils/renderMarkupUtils";
import noteFields from './utils/noteFields';
import { ModelType, ViewHandle } from "api/types";

const logger = Logger.create('YesYouCan: messageHandler');

type MessageHandler = (message:IpcMessage) => Promise<any>;
type LoadSelectedNoteCallback = ()=> Promise<Note>;
type SelectedNoteIdRef = { current: string };

const setNoteHandler = async (editorHandle: ViewHandle, selectedNote: Note, messageNote:Note) => {
	const newBoard = await parseNote(messageNote.id, messageNote.body);
	const currentBoard = await parseNote(selectedNote.id, selectedNote.body);

	if (messageNote.id !== selectedNote.id) {
		logger.info('NOT updating note - current note has changed while the board was being updated');
		return;
	}

	if (boardsEqual(newBoard, currentBoard)) {
		logger.info('NOT updating note - board has not changed');
	} else {
		logger.info('Updating note - board has changed');
		await joplin.views.editors.saveNote(editorHandle, {
			noteId: messageNote.id,
			body: messageNote.body,
		});

		// For auto-archiving: if a card has just been moved to the last stack, the delay starts now
		await saveLastStackAddedDates(newBoard);
	}
}

const messageHandlers = (
	editorHandle: ViewHandle,
	getSelectedNote: LoadSelectedNoteCallback,
	selectedNoteIdRef: SelectedNoteIdRef,
): Record<IpcMessageType, MessageHandler> => ({

	'isReady': null,

	'cardMessage': null,

	'updateBoardFromNote': null,

	'insertText': null,
	
	'getNote': async (_message:IpcMessage) => {
		const response = await getSelectedNote();
		logger.info('PostMessagePlugin (Webview): Responding with:', response);
		return { id: response.id, body: response.body };
	},

	'getNotes': async (message:IpcMessage) => {
		const noteIds = message.value as string[];
		const notes:Note[] = [];
		for (const noteId of noteIds) {
			notes.push(await joplin.data.get(['notes', noteId], { fields: noteFields }));
		}
		return notes;
	},
	
	// Used on mobile, where the GotoAnything dialog is not available
	'searchNotes': async (message:IpcMessage):Promise<NoteSearchResult[]> => {
		// Each word is prefix-matched, so that results show up while the user is typing. Characters
		// that have a special meaning in the Joplin search syntax are removed, and ":" separates words
		// so that the text is not taken as a search filter such as "tag:".
		const words = ((message.value as string) || '')
			.split(/[\s:]+/)
			.map(w => w.replace(/["*]/g, '').replace(/^-+/, ''))
			.filter(w => !!w);

		if (!words.length) return [];

		const result = await joplin.data.get(['search'], {
			query: words.map(w => w + '*').join(' '),
			fields: ['id', 'title', 'deleted_time'],
			limit: maxNoteSearchResults,
		});

		return (result.items as Note[])
			.filter(n => !n.deleted_time)
			.map(n => ({ id: n.id, title: n.title }));
	},

	// Used on desktop. Returns the ID of the note picked by the user, or null if they picked something
	// else. If the user closes the dialog without picking anything, the command never returns.
	'pickNoteWithGotoAnything': async () => {
		const titleOnlyMode = 1; // Same mode as the app's "Link to note" command
		const result = await joplin.commands.execute('gotoAnything', 'controlledApi', { mode: titleOnlyMode });
		if (!result || result.type !== ModelType.Note) return null;
		return result.item.id as string;
	},

	// Returns all the boards, sorted by title
	'getBoards': async ():Promise<NoteSearchResult[]> => {
		// The search engine splits "kanban-settings" into two words, so searching for "kanban" finds all
		// the boards, and possibly a few other notes, which are filtered out below.
		const maxPages = 10;
		const boards:NoteSearchResult[] = [];

		for (let page = 1; page <= maxPages; page++) {
			const result = await joplin.data.get(['search'], {
				query: 'kanban',
				fields: ['id', 'title', 'body', 'deleted_time'],
				limit: maxNoteSearchResults,
				page,
			});

			for (const note of result.items as Note[]) {
				if (note.deleted_time || !noteIsBoard(note.body)) continue;
				boards.push({ id: note.id, title: note.title });
			}

			if (!result.has_more) break;
		}

		return boards.sort((a, b) => a.title.localeCompare(b.title));
	},

	// Adds a card to another board. Removing it from the current board is done by the board UI.
	'moveCardToBoard': async (message:IpcMessage) => {
		const { targetNoteId, card, stackTitle } = message.value as { targetNoteId:string, card:MovedCard, stackTitle:string };

		if (targetNoteId === selectedNoteIdRef.current) throw new Error('Cannot move a card to the same board');

		const note:Note = await joplin.data.get(['notes', targetNoteId], { fields: ['id', 'body', 'deleted_time'] });
		if (!note || note.deleted_time || !noteIsBoard(note.body)) throw new Error('Note is not a board: ' + targetNoteId);

		const board = await parseNote(note.id, note.body);
		const location = (board.settings.cardInsertLocation || await joplin.settings.value('cardInsertLocation')) as CardInsertLocation;
		const newBoard = addCardToBoard(board, card, stackTitle, location);

		await joplin.data.put(['notes', note.id], null, { body: serializeBoard(newBoard) });

		// For auto-archiving: the card may have been added to the last stack of the other board, and
		// the delay starts now, not when the other board is next opened
		await saveLastStackAddedDates(newBoard);
	},

	'shouldUseDarkColors': async () => {
		return joplin.shouldUseDarkColors();
	},

	'renderBodies': async (message:IpcMessage) => {
		const cardsToRender = JSON.parse(message.value) as Record<string, CardToRender>;

		return processRenderedCards(
			cardsToRender,
			noteId => joplin.data.get(['notes', noteId], { fields: noteFields }),
			(markup, option) => joplin.commands.execute('renderMarkup', 1, markup, null, option),
		);
	},

	'getTags': async (message:IpcMessage) => {
		return getNotesTags(message.value as string[], async noteId => {
			const result = await joplin.data.get(['notes', noteId, 'tags']);
			return result.items;
		});
	},

	'updateNoteFromBoard': async (message:IpcMessage) => {
		await setNoteHandler(editorHandle, await getSelectedNote(), message.value as Note);
	},

	'setNoteProps': async (message:IpcMessage) => {
		const { noteId, props } = message.value;
		delete props.id;
		if (!Object.keys(props).length) throw new Error('Cannot set empty props on note: ' + noteId);
		await joplin.data.put(['notes', noteId], null, props);
	},

	'setNoteCheckbox': async (message:IpcMessage) => {
		const { cardMessage, noteId } = message.value;
		const note:Note = await joplin.data.get(['notes', noteId], { fields: ['body'] });
		const newBody = toggleCheckbox(cardMessage, note.body);
		if (noteId === selectedNoteIdRef.current) {
			await joplin.views.editors.saveNote(editorHandle, {
				noteId,
				body: newBody,
			});
		} else {
			await joplin.data.put(['notes', noteId], null, { body: newBody });
		}
	},

	'openItem': async (message:IpcMessage) => {
		await joplin.commands.execute('openItem', message.value);
	},

	'openNote': async (message:IpcMessage) => {
		await joplin.commands.execute('openNote', message.value);
	},

	'getSettings': async (_message:IpcMessage) => {
		return await (joplin.settings as any).values(Object.keys(pluginSettingItems));
	},

	'getAppSettings': async ():Promise<AppSettings> => {
		const versionInfo = await joplin.versionInfo();

		return {
			dateFormat: await joplin.settings.globalValue('dateFormat'),
			timeFormat: await joplin.settings.globalValue('timeFormat'),
			// This setting only exists on mobile
			viewerFontSize: versionInfo.platform === 'mobile' ? await joplin.settings.globalValue('style.viewer.fontSize') : null,
			// This setting only exists on desktop
			viewerFontFamily: versionInfo.platform === 'desktop' ? await joplin.settings.globalValue('style.viewer.fontFamily') : null,
		};
	},

	'getPluginAssetDir': async () => {
		return joplin.settings.globalValue('pluginAssetDir');
	},

	'scrollToCard': async (message:IpcMessage) => {
		await joplin.commands.execute('showEditorPlugin', null, false);
		await msleep(500);
		// `editor.scrollToText` would need to be changed to support scrolling to a header, when
		// there are multiple headers with the same title
		if (message.value.cardIndex > 0) logger.warn('Not implemented: There is more than one card with the same title - will scroll to the first card with that title');
		await joplin.commands.execute('editor.scrollToText', { text: message.value.cardTitle , element: 'h2' });
	},

	'createNote': async (message:IpcMessage) => {
		const selectedNote = await getSelectedNote();

		const newNote = await joplin.data.post(['notes'], null, {
			parent_id: selectedNote.parent_id,
			title: message.value.title,
			body: message.value.body,
			is_todo: message.value.is_todo ? 1 : 0,
		});

		return newNote;
	},

	'deleteNote': async (message:IpcMessage) => {
		await joplin.data.delete(['notes', message.value]);
	},

	'duplicateNote': async (message:IpcMessage) => {
		const noteId = message.value as string;
		const note = await joplin.data.get(['notes', noteId], {
			fields: noteFields,
		});

		const tags = await joplin.data.get(['notes', noteId, 'tags']);
		const tagTitles:string[] = tags.items.map(t => t.title);

		const newNote = {
			...note,
			title: note.title + ' - Copy',
			tags: tagTitles.join(','),
		};
		
		delete newNote.id;

		return await joplin.data.post(['notes'], null, newNote);
	},
});

export default messageHandlers;
