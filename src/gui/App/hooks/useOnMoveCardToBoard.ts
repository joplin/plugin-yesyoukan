import { produce } from "immer";
import { useCallback, useRef, useState } from "react";
import { CardHandler } from "../../CardViewer";
import { findCardIndex } from "../../../utils/board";
import { Board, NoteSearchResult, WebviewApi } from "../../../utils/types";
import { filterNotesByTitle, MovedCard } from "../../../utils/moveCard";
import Logger from "@joplin/utils/Logger";
import { ClearUndo } from "./useHistory";

const logger = Logger.create('YesYouKan: useOnMoveCardToBoard');

interface Props {
	board: Board;
	webviewApi: WebviewApi;
	setBoard: (value: React.SetStateAction<Board>) => void;
	clearUndo: ClearUndo;
}

export default (props:Props) => {
	// ID of the card being moved - the board picker dialog is displayed while it is set
	const [moveCardId, setMoveCardId] = useState<string|null>(null);
	const boardsPromiseRef = useRef<Promise<NoteSearchResult[]>|null>(null);

	const onMoveCardToBoard = useCallback<CardHandler>((event) => {
		// The list of boards is loaded once when the dialog is opened, and then filtered as the user
		// types
		boardsPromiseRef.current = props.webviewApi.postMessage<NoteSearchResult[]>({ type: 'getBoards' });
		setMoveCardId(event.cardId);
	}, [props.webviewApi]);

	const searchBoards = useCallback(async (query:string) => {
		return filterNotesByTitle(await boardsPromiseRef.current, query);
	}, []);

	const onMoveCardCancel = useCallback(() => {
		setMoveCardId(null);
	}, []);

	const onMoveCardSelect = useCallback(async (targetNoteId:string) => {
		setMoveCardId(null);

		const [stackIndex, cardIndex] = findCardIndex(props.board, moveCardId);
		const stack = props.board.stacks[stackIndex];
		const card = stack.cards[cardIndex];

		const movedCard:MovedCard = {
			title: card.title,
			body: card.body || '',
			settings: card.settings,
		};

		// The card is only removed from this board once it has been added to the other one, so that
		// it's not lost if something goes wrong
		try {
			await props.webviewApi.postMessage({
				type: 'moveCardToBoard',
				value: { targetNoteId, card: movedCard, stackTitle: stack.title },
			});
		} catch (error) {
			logger.error('Could not move card:', error);
			alert('Could not move the card: ' + error.message);
			return;
		}

		props.setBoard(current => {
			// The board may have been updated from the note while the card was being moved
			let indexes:number[];
			try {
				indexes = findCardIndex(current, card.id);
			} catch (error) {
				logger.warn('Moved card is no longer on the board:', card.id);
				return current;
			}

			return produce(current, draft => {
				draft.stacks[indexes[0]].cards.splice(indexes[1], 1);
			});
		});

		// The move cannot be undone, since the card is now on the other board, and the previous states
		// of this board still contain it
		props.clearUndo();
	}, [props.board, props.webviewApi, props.setBoard, props.clearUndo, moveCardId]);

	return { moveCardId, onMoveCardToBoard, searchBoards, onMoveCardCancel, onMoveCardSelect };
}
