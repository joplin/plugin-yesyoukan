import { getCardTitleAndIndex, moveCard } from "./board";
import { applyFilters } from "./filters";
import { parseNote, serializeBoard } from "./noteParser";
import { Board } from "./types";

const noteBody1 = `# Draft

## Post 1

Content 1

## Post 2

Content 2

## Post 3

Content 3

# To review

## Post 3

Content 3 again

\`\`\`kanban-settings
# Do not remove this block
confirmKey: Shift+Enter
stackWidth: 100
\`\`\`
`

describe('board', () => {
	
	it('should get the card title and index', async () => {
		const board = await parseNote('abcd', noteBody1);

		{
			const card = board.stacks[0].cards[0];
			expect(getCardTitleAndIndex(board, card.id)).toEqual({ title: 'Post 1', index: 0 });
		}

		{
			const card = board.stacks[0].cards[2];
			expect(getCardTitleAndIndex(board, card.id)).toEqual({ title: 'Post 3', index: 0 });
		}

		{
			const card = board.stacks[1].cards[0];
			expect(getCardTitleAndIndex(board, card.id)).toEqual({ title: 'Post 3', index: 1 });
		}
	});

	describe('moveCard', () => {

		const filteredBoardBody = `# Backlog

## Untagged 1

## Untagged 2

## Tagged 1

# Doing

## Untagged 3

## Tagged 2

\`\`\`kanban-settings
# Do not remove this block
filters: {"tagIds":["t1"]}
\`\`\`
`;

		const getTitles = (board:Board) => board.stacks.map(s => s.cards.map(c => c.title));

		const createFilteredBoard = async () => {
			const board = await parseNote('abcd', filteredBoardBody);
			for (const stack of board.stacks) {
				for (const card of stack.cards) {
					if (card.title.startsWith('Tagged')) card.tags = [{ id: 't1', title: 'urgent' }];
				}
			}
			return board;
		};

		const findCardId = (board:Board, title:string) => {
			for (const stack of board.stacks) {
				for (const card of stack.cards) {
					if (card.title === title) return card.id;
				}
			}
			throw new Error('Not found: ' + title);
		};

		it('should move a card when the board is not filtered', async () => {
			const board = await parseNote('abcd', noteBody1);
			const cardId = board.stacks[0].cards[0].id;

			// Same as what the drag and drop library reports: the destination index is the index
			// once the card has been removed from the source stack
			expect(getTitles(moveCard(board, board, cardId, board.stacks[0].id, 2))).toEqual([['Post 2', 'Post 3', 'Post 1'], ['Post 3']]);
			expect(getTitles(moveCard(board, board, cardId, board.stacks[1].id, 0))).toEqual([['Post 2', 'Post 3'], ['Post 1', 'Post 3']]);
			expect(getTitles(moveCard(board, board, cardId, board.stacks[1].id, 1))).toEqual([['Post 2', 'Post 3'], ['Post 3', 'Post 1']]);
		});

		it('should move the dragged card when the board is filtered', async () => {
			const board = await createFilteredBoard();
			const visibleBoard = applyFilters(board).board;

			expect(getTitles(visibleBoard)).toEqual([['Tagged 1'], ['Tagged 2']]);

			// Drag "Tagged 1" (visible index 0) below "Tagged 2" (visible index 1 in "Doing")
			const newBoard = moveCard(board, visibleBoard, findCardId(board, 'Tagged 1'), board.stacks[1].id, 1);
			expect(getTitles(newBoard)).toEqual([['Untagged 1', 'Untagged 2'], ['Untagged 3', 'Tagged 2', 'Tagged 1']]);
		});

		it('should insert the card before the visible card at the destination index', async () => {
			const board = await createFilteredBoard();
			const visibleBoard = applyFilters(board).board;

			const newBoard = moveCard(board, visibleBoard, findCardId(board, 'Tagged 1'), board.stacks[1].id, 0);
			expect(getTitles(newBoard)).toEqual([['Untagged 1', 'Untagged 2'], ['Untagged 3', 'Tagged 1', 'Tagged 2']]);
		});

		it('should move a card to a stack where all the cards are hidden', async () => {
			const board = await createFilteredBoard();
			board.stacks[1].cards[1].tags = [];
			const visibleBoard = applyFilters(board).board;

			const newBoard = moveCard(board, visibleBoard, findCardId(board, 'Tagged 1'), board.stacks[1].id, 0);
			expect(getTitles(newBoard)).toEqual([['Untagged 1', 'Untagged 2'], ['Untagged 3', 'Tagged 2', 'Tagged 1']]);
		});

	});

});
