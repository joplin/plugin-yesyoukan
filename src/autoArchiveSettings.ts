import joplin from 'api';
import { Board, LastStackAddedDates } from './utils/types';
import { recordLastStackAddedDates } from './utils/autoArchive';

// Maps board note IDs to their archive note IDs
export const getArchiveNoteIds = async():Promise<Record<string, string>> => {
	const s = await joplin.settings.value('archiveNoteIds');
	if (!s) return {};
	return JSON.parse(s) as Record<string, string>;
};

const doSaveLastStackAddedDates = async (board:Board):Promise<LastStackAddedDates|null> => {
	const settings = await joplin.settings.values(['lastStackAddedDates', 'autoArchiveDelayDays']);
	if (!settings.autoArchiveDelayDays) return null;

	const archiveNoteIds = Object.values(await getArchiveNoteIds());
	if (archiveNoteIds.includes(board.noteId)) return null;

	// The default value of the setting is 0, before any date has been saved
	const lastStackAddedDates = (settings.lastStackAddedDates || {}) as LastStackAddedDates;
	const newDates = await recordLastStackAddedDates(board, lastStackAddedDates);

	if (newDates !== lastStackAddedDates) {
		await joplin.settings.setValue('lastStackAddedDates', newDates);
	}

	return newDates;
};

let saveQueue:Promise<unknown> = Promise.resolve();

// Records when the cards have been added to the last stack of the board, so that they can be
// archived after the delay. Needs to be called whenever the board changes, so that the date is when
// the card was moved, and not when the board was next opened.
//
// The setting is read, updated and saved, so the calls are made one at a time - otherwise when two
// boards are saved at the same time (for example when a card is moved to another board), one of the
// updates could be lost.
//
// Returns the updated dates, or null if auto-archiving is disabled or the board is an archive.
export const saveLastStackAddedDates = (board:Board):Promise<LastStackAddedDates|null> => {
	const result = saveQueue.then(() => doSaveLastStackAddedDates(board));
	saveQueue = result.catch(() => {});
	return result;
};
