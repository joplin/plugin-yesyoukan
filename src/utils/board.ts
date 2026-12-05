import { produce } from "immer";
import { parseAsNoteLink } from "./noteParser";
import { Board, Tag } from "./types";

export const findCardIndex = (board:Board, cardId:string) => {
	for (const [stackIndex, stack] of board.stacks.entries()) {
		for (const [cardIndex, card] of stack.cards.entries()) {
			if (card.id === cardId) return [stackIndex, cardIndex];
		}
	}

	throw new Error('Could not find stack for card: ' + cardId);
}

export const findStackIndex = (board:Board, stackId:string) => {
	const index = board.stacks.findIndex(s => s.id === stackId);
	if (index < 0) throw new Error('Could not find stack: ' + stackId);
	return index;
}

export const findCard = (board:Board, cardId:string) => {
	const [stackIndex, cardIndex] = findCardIndex(board, cardId);
	return board.stacks[stackIndex].cards[cardIndex];
}

export const findStack = (board:Board, stackId:string) => {
	const stackIndex = findStackIndex(board, stackId);
	return board.stacks[stackIndex];
}

export const getCardTitleAndIndex = (board:Board, cardId:string) => {
	const [stackIndex, cardIndex] = findCardIndex(board, cardId);
	const card = board.stacks[stackIndex].cards[cardIndex];
	let cardWithTitleIndex = 0;
	for (let si = 0; si <= stackIndex; si++) {
		const stack = board.stacks[si];
		for (let ci = 0; ci < stack.cards.length; ci++) {
			const c = board.stacks[si].cards[ci];
			if (stackIndex === si && cardIndex === ci) break;

			if (c.title === card.title) cardWithTitleIndex++;
		}
	}

	return {
		title: card.title,
		index: cardWithTitleIndex,
	}
}

export const getCardNoteIds = (board:Board) => {
	const output:Record<string, string> = {};
	for (const [, stack] of board.stacks.entries()) {
		for (const [, card] of stack.cards.entries()) {
			const noteLink = parseAsNoteLink(card.title);
			if (noteLink) {
				output[card.id] = noteLink.id;
			}
		}
	}
	return output;
}

export const getCardTags = (board:Board) => {
	const output:Record<string, Tag[]> = {};
	for (const [, stack] of board.stacks.entries()) {
		for (const [, card] of stack.cards.entries()) {
			if (card.tags && card.tags.length) output[card.id] = card.tags;
		}
	}
	return output;
}

export const getAllNoteIds = (board:Board) => {
	const output:string[] = [];
	for (const [, stack] of board.stacks.entries()) {
		for (const [, card] of stack.cards.entries()) {
			const noteLink = parseAsNoteLink(card.title);
			if (noteLink) output.push(noteLink.id);			
		}
	}
	return output;
}

// Moves a card to a stack, at the given index. When the board is filtered, the index is relative to
// the visible cards of the destination stack (as reported by the drag and drop library), so it's
// converted to an index in the full stack: the card is inserted before the visible card that is
// currently at this index, or after the last visible card.
export const moveCard = (board:Board, visibleBoard:Board, cardId:string, destinationStackId:string, destinationVisibleIndex:number) => {
	return produce(board, draft => {
		const [sourceStackIndex, sourceCardIndex] = findCardIndex(draft, cardId);
		const [card] = draft.stacks[sourceStackIndex].cards.splice(sourceCardIndex, 1);

		const destinationStack = draft.stacks[findStackIndex(draft, destinationStackId)];
		const visibleCardIds = findStack(visibleBoard, destinationStackId).cards
			.map(c => c.id)
			.filter(id => id !== cardId);

		const visibleIndexes:number[] = [];
		for (const [index, c] of destinationStack.cards.entries()) {
			if (visibleCardIds.includes(c.id)) visibleIndexes.push(index);
		}

		let insertIndex:number;
		if (destinationVisibleIndex < visibleIndexes.length) {
			insertIndex = visibleIndexes[destinationVisibleIndex];
		} else if (visibleIndexes.length) {
			insertIndex = visibleIndexes[visibleIndexes.length - 1] + 1;
		} else {
			insertIndex = destinationStack.cards.length;
		}

		destinationStack.cards.splice(insertIndex, 0, card);
	});
}
