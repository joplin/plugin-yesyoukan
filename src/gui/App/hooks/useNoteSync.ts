import { useEffect, useRef, useState } from "react";
import { boardsEqual, noteIsBoard, parseNote, serializeBoard } from "../../../utils/noteParser";
import { Board, Note, WebviewApi } from "../../../utils/types";
import { ClearUndo } from "./useHistory";
import Logger from "@joplin/utils/Logger";
import AsyncActionQueue from "../../../utils/AsyncActionQueue";
import { AfterSetNoteAction } from "../utils/types";

const logger = Logger.create('YesYouKan: useNoteSync');

const updateNoteQueue = new AsyncActionQueue(100);

interface Props {
	board: Board;
	webviewApi: WebviewApi;
	setBoard: (value: React.SetStateAction<Board>) => void;
	clearUndo: ClearUndo;
	afterSetNoteAction: React.MutableRefObject<AfterSetNoteAction>;
	onInsertText: (text:string) => void;
}

export default (props:Props) => {
	const [isReadySent, setIsReadySent] = useState<boolean>(false);
	const enabled = useRef<boolean>(false);
	const ignoreNextBoardUpdate = useRef<boolean>(false);
	const latestNoteVersion = useRef<number>(0);
	const selectedNoteId = useRef<string>('');
	const displayedNoteId = useRef<string>('');

	useEffect(() => {
		const fn = async() => {
			if (isReadySent) return;
			setIsReadySent(true);
			logger.info('Sending isReady message...');
			await props.webviewApi.postMessage<string>({ type: 'isReady' });
		}

		void fn();
	}, [isReadySent]);
	
	useEffect(() => {
		props.webviewApi.onMessage(async (event) => {
			const message = event.message;

			if (message.type === 'updateBoardFromNote') {
				const note = message.value as Note;
				if (!note?.id) return;
				selectedNoteId.current = note.id;
				// The body can be empty, or not a board yet, while the note is loading.
				// Once this note's board has been shown, display later non-board bodies too.
				if (!note.body) return;
				if (!noteIsBoard(note.body) && note.id !== displayedNoteId.current) return;
				const version = ++latestNoteVersion.current;
				const newBoard = await parseNote(note.id, note.body);
				if (version !== latestNoteVersion.current || note.id !== selectedNoteId.current) return;
				enabled.current = true;
				displayedNoteId.current = note.id;
				props.setBoard(current => {
					if (boardsEqual(current, newBoard)) {
						logger.info('Board has not changed - skipping update');
						return current;
					}
					logger.info('Board has changed - updating');
					props.clearUndo();
					ignoreNextBoardUpdate.current = true;
					return newBoard;
				});
			} else if (message.type === 'insertText') {
				if (enabled.current) props.onInsertText(message.value as string);
			} else {
				logger.warn('Unknown message:' + JSON.stringify(message));
			}
		});

		// The first read can still return the previously selected note while a new board
		// is opening. Register the update listener first, and ignore this read if a newer
		// board update arrives while it is pending.
		const initialVersion = latestNoteVersion.current;
		void (async () => {
			try {
				const note = await props.webviewApi.postMessage<Note>({ type: 'getNote' });
				if (!note || !noteIsBoard(note.body)) return;
				const newBoard = await parseNote(note.id, note.body);
				if (selectedNoteId.current && note.id !== selectedNoteId.current) return;
				if (initialVersion !== latestNoteVersion.current) return;
				enabled.current = true;
				displayedNoteId.current = note.id;
				props.setBoard(current => {
					if (boardsEqual(current, newBoard)) return current;
					ignoreNextBoardUpdate.current = true;
					return newBoard;
				});
			} catch (error) {
				logger.warn('Could not read the initial note:', error);
			}
		})();
	}, [props.onInsertText]);

	useEffect(() => {
		logger.info('useEffect: ignoreNextBoardUpdate.current', ignoreNextBoardUpdate.current);

		if (!ignoreNextBoardUpdate.current) {
			updateNoteQueue.push(async () => {
				logger.info('Board has changed - updating note body...');
				const noteBody = serializeBoard(props.board);
				await props.webviewApi.postMessage({ type: 'updateNoteFromBoard', value: { id: props.board.noteId, body: noteBody }});

				if (props.afterSetNoteAction.current) {
					const action = props.afterSetNoteAction.current;
					props.afterSetNoteAction.current = null;
					if (action.type === 'openNote') {
						await props.webviewApi.postMessage({ type: 'openNote', value: action.noteId });
					}
				}
			});
		}
		ignoreNextBoardUpdate.current = false;
	}, [props.board]);
}
