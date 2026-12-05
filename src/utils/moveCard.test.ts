import { parseNote, serializeBoard } from "./noteParser";
import { addCardToBoard, filterNotesByTitle, MovedCard } from "./moveCard";
import { CardInsertLocation } from "./types";

const targetBoardMarkdown = `# Backlog

## Existing backlog card

# In progress

## Existing card

Some text

# Done

\`\`\`kanban-settings
# Do not remove this block
\`\`\`
`;

const card:MovedCard = {
	title: 'Moved card',
	body: 'Moved body',
	settings: { backgroundColor: 'red' },
};

const getStackCardTitles = (board:Awaited<ReturnType<typeof parseNote>>, stackIndex:number) => {
	return board.stacks[stackIndex].cards.map(c => c.title);
};

describe('moveCard', () => {

	it('should add the card to the stack with the same title', async () => {
		const board = await parseNote('target', targetBoardMarkdown);
		const newBoard = addCardToBoard(board, card, 'In Progress ', CardInsertLocation.Bottom);

		expect(getStackCardTitles(newBoard, 1)).toEqual(['Existing card', 'Moved card']);

		// The original board is not modified
		expect(getStackCardTitles(board, 1)).toEqual(['Existing card']);
	});

	it('should add the card to the first stack if no stack has the same title', async () => {
		const board = await parseNote('target', targetBoardMarkdown);
		const newBoard = addCardToBoard(board, card, 'Review', CardInsertLocation.Bottom);

		expect(getStackCardTitles(newBoard, 0)).toEqual(['Existing backlog card', 'Moved card']);
	});

	it('should add the card at the top of the stack', async () => {
		const board = await parseNote('target', targetBoardMarkdown);
		const newBoard = addCardToBoard(board, card, 'Backlog', CardInsertLocation.Top);

		expect(getStackCardTitles(newBoard, 0)).toEqual(['Moved card', 'Existing backlog card']);
	});

	it('should create a stack if the board has none', async () => {
		const board = await parseNote('target', '```kanban-settings\n# Do not remove this block\n```\n');
		const newBoard = addCardToBoard(board, card, 'Doing', CardInsertLocation.Bottom);

		expect(newBoard.stacks.map(s => s.title)).toEqual(['Doing']);
		expect(getStackCardTitles(newBoard, 0)).toEqual(['Moved card']);
	});

	it('should keep the card body and settings', async () => {
		const board = await parseNote('target', targetBoardMarkdown);
		const newBoard = addCardToBoard(board, card, 'Done', CardInsertLocation.Bottom);

		// Check what is actually saved to the note
		const savedBoard = await parseNote('target', serializeBoard(newBoard));
		const movedCard = savedBoard.stacks[2].cards[0];
		expect(movedCard.title).toBe('Moved card');
		expect(movedCard.body).toBe('Moved body');
		expect(movedCard.settings).toEqual({ backgroundColor: 'red' });
	});

	it('should not add a note that is already on the board', async () => {
		const noteId = '0123456789abcdef0123456789abcdef';
		const board = await parseNote('target', targetBoardMarkdown.replace('## Existing card', `## [Linked note](:/${noteId})`));

		const linkedCard:MovedCard = { title: `[Linked note](:/${noteId})`, body: '' };
		expect(() => addCardToBoard(board, linkedCard, 'Backlog', CardInsertLocation.Bottom)).toThrow('already on that board');

		// Another note can still be added
		const otherCard:MovedCard = { title: '[Other note](:/fedcba9876543210fedcba9876543210)', body: '' };
		const newBoard = addCardToBoard(board, otherCard, 'Backlog', CardInsertLocation.Bottom);
		expect(getStackCardTitles(newBoard, 0)).toEqual(['Existing backlog card', otherCard.title]);
	});

	it('should filter notes by title', () => {
		const notes = [
			{ id: '1', title: 'Work board' },
			{ id: '2', title: 'Personal board' },
			{ id: '3', title: 'Home projects' },
		];

		expect(filterNotesByTitle(notes, '').map(n => n.id)).toEqual(['1', '2', '3']);
		expect(filterNotesByTitle(notes, 'board').map(n => n.id)).toEqual(['1', '2']);
		expect(filterNotesByTitle(notes, 'BOARD pers').map(n => n.id)).toEqual(['2']);
		expect(filterNotesByTitle(notes, 'nothing').map(n => n.id)).toEqual([]);
	});

});
