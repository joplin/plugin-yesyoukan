import { getNotesTags } from "./tags";
import { Tag } from "./types";

describe('tags', () => {

	it('should return the tags of each note in a format that survives JSON serialization', async () => {
		const tags:Record<string, Tag[]> = {
			'11111111111111111111111111111111': [{ id: 't1', title: 'aufwand-2' }],
			'22222222222222222222222222222222': [],
		};

		const result = await getNotesTags(Object.keys(tags), async noteId => tags[noteId]);

		// On mobile, messages between the plugin and the board UI are serialized to JSON
		expect(JSON.parse(JSON.stringify(result))).toEqual(tags);
	});

});
