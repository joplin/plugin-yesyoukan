import { OnDragEndResponder } from "@hello-pangea/dnd";
import { useCallback } from "react";
import { Board } from "../../../utils/types";
import { PushUndo } from "./useHistory";
import { produce } from "immer";
import { moveCard } from "../../../utils/board";

interface Props {
	board: Board;
	// The board as displayed, with the filtered out cards removed. The indexes reported by the drag
	// and drop library are relative to this board.
	visibleBoard: Board;
	setBoard: (value: React.SetStateAction<Board>) => void;
	pushUndo: PushUndo;
}

export default (props:Props) => {
	const onDragEnd:OnDragEndResponder = useCallback((result) => {
		const { destination, source, type, draggableId } = result;

		if (!destination) return;
		if (destination.droppableId === source.droppableId && destination.index === source.index) return

		props.pushUndo(props.board);

		if (type === 'card') {
			props.setBoard(moveCard(props.board, props.visibleBoard, draggableId, destination.droppableId, destination.index));
		} else if (type === "column") {
			const newBoard = produce(props.board, draft => {
				const removed = draft.stacks.splice(source.index, 1);
				draft.stacks.splice(destination.index, 0, removed[0]);
			});

			props.setBoard(newBoard);
		} else {
			throw new Error('Unknown type: ' + type);
		}
	}, [props.board, props.visibleBoard]);

	return onDragEnd;
}