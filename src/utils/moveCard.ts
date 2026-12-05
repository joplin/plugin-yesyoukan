import { produce } from "immer";
import { Board, CardInsertLocation, CardSettings, NoteSearchResult } from "./types";
import { createCard } from "./cards";
import uuid from "./uuid";

// The part of a card that is saved in the board note, and that is moved to the other board
export interface MovedCard {
	title: string;
	body: string;
	settings?: CardSettings;
}

const normalizeStackTitle = (title:string) => title.trim().toLowerCase();

// Adds the card to the stack that has the same title as the stack it comes from, or to the first
// stack if there is no such stack.
export const addCardToBoard = (board:Board, card:MovedCard, stackTitle:string, location:CardInsertLocation) => {
	return produce(board, draft => {
		if (!draft.stacks.length) {
			draft.stacks.push({ id: uuid(), title: stackTitle, cards: [] });
		}

		const stack = draft.stacks.find(s => normalizeStackTitle(s.title) === normalizeStackTitle(stackTitle)) || draft.stacks[0];

		const newCard = createCard(card.title, card.body);
		if (card.settings && Object.keys(card.settings).length) newCard.settings = { ...card.settings };

		if (location === CardInsertLocation.Top) {
			stack.cards.unshift(newCard);
		} else {
			stack.cards.push(newCard);
		}
	});
}

// Filters notes by title, for search dialogs that have all the notes available. All the words of
// the query must be in the title.
export const filterNotesByTitle = (notes:NoteSearchResult[], query:string) => {
	const words = query.toLowerCase().split(/\s+/).filter(w => !!w);
	return notes.filter(note => {
		const title = note.title.toLowerCase();
		return words.every(w => title.includes(w));
	});
}
