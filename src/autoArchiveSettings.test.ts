import { parseNote } from './utils/noteParser';
import { processAutoArchiving } from './utils/autoArchive';
import { Day } from './utils/time';
import { Board } from './utils/types';

// In-memory replacement for the plugin settings
const settings:Record<string, any> = {};

jest.mock('api', () => ({
	__esModule: true,
	default: {
		settings: {
			value: async (key:string) => settings[key],
			values: async (keys:string[]) => {
				const output:Record<string, any> = {};
				for (const key of keys) output[key] = settings[key];
				return output;
			},
			setValue: async (key:string, value:any) => { settings[key] = value; },
		},
	},
}), { virtual: true });

import { saveLastStackAddedDates } from './autoArchiveSettings';

const boardMarkdown = (doneCards:string[]) => `# Doing

## Card 1

# Done

${doneCards.map(c => `## ${c}\n`).join('\n')}
\`\`\`kanban-settings
# Do not remove this block
\`\`\`
`;

const createArchive = ():Board => ({ noteId: 'archive', settings: {}, stacks: [{ id: 'a', title: 'Archive', cards: [] }] });

describe('autoArchiveSettings', () => {

	beforeEach(() => {
		for (const key of Object.keys(settings)) delete settings[key];
		settings.lastStackAddedDates = {};
		settings.autoArchiveDelayDays = 1;
		settings.archiveNoteIds = '';
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('should archive a card after the delay counted from when it was moved', async () => {
		const start = new Date('2026-01-10T10:00:00Z').getTime();

		// Day 0: the board is opened, then the card is moved to the last stack and the board saved
		jest.setSystemTime(start);
		await saveLastStackAddedDates(await parseNote('board', boardMarkdown([])));
		jest.setSystemTime(start + 60 * 1000);
		await saveLastStackAddedDates(await parseNote('board', boardMarkdown(['Moved card'])));

		// Day 1, a bit more than one day later: the board is opened again, and the card should be
		// archived. Previously the date was only recorded when the board was opened, so the card
		// would only have been archived on day 2.
		jest.setSystemTime(start + Day + 2 * 60 * 1000);
		const board = await parseNote('board', boardMarkdown(['Moved card']));
		const dates = await saveLastStackAddedDates(board);
		const result = await processAutoArchiving(board, createArchive(), dates, 1);

		expect(result.board.stacks[1].cards).toEqual([]);
		expect(result.archive.stacks[0].cards.map(c => c.title)).toEqual(['Moved card']);
	});

	it('should work before any date has been saved', async () => {
		// Default value of the setting
		settings.lastStackAddedDates = 0;
		const dates = await saveLastStackAddedDates(await parseNote('board', boardMarkdown(['Card'])));
		expect(Object.keys(dates.board).length).toBe(1);
	});

	it('should not lose any date when two boards are saved at the same time', async () => {
		await Promise.all([
			saveLastStackAddedDates(await parseNote('board1', boardMarkdown(['Card 1']))),
			saveLastStackAddedDates(await parseNote('board2', boardMarkdown(['Card 2']))),
		]);

		expect(Object.keys(settings.lastStackAddedDates).sort()).toEqual(['board1', 'board2']);
	});

	it('should do nothing if auto-archiving is disabled', async () => {
		settings.autoArchiveDelayDays = 0;
		expect(await saveLastStackAddedDates(await parseNote('board', boardMarkdown(['Card'])))).toBe(null);
		expect(settings.lastStackAddedDates).toEqual({});
	});

	it('should not record dates for archive boards', async () => {
		settings.archiveNoteIds = JSON.stringify({ board: 'archive' });
		expect(await saveLastStackAddedDates(await parseNote('archive', boardMarkdown(['Card'])))).toBe(null);
		expect(settings.lastStackAddedDates).toEqual({});
	});

});
