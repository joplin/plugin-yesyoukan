import { Tag } from "./types";

// Returns the tags of each note, keyed by note ID. The result is sent to the board UI, so it must
// survive JSON serialization, as on mobile.
export const getNotesTags = async (noteIds:string[], fetchNoteTags:(noteId:string) => Promise<Tag[]>) => {
	const output:Record<string, Tag[]> = {};

	for (const noteId of noteIds) {
		output[noteId] = await fetchNoteTags(noteId);
	}

	return output;
}
