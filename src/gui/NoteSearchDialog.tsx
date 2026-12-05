import * as React from 'react';
import { useEffect, useState } from 'react';
import {
	Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
	List, ListItemButton, ListItemText, Typography,
} from '@mui/material';
import { maxNoteSearchResults, NoteSearchResult } from '../utils/types';
import Logger from '@joplin/utils/Logger';

const logger = Logger.create('YesYouKan: NoteSearchDialog');

interface Props {
	title: string;
	placeholder: string;
	search: (query:string) => Promise<NoteSearchResult[]>;
	// If false, nothing is listed until the user types something
	listWithoutQuery: boolean;
	noResultsMessage: string;
	// Notes that cannot be selected, such as the board itself
	excludedNoteIds: string[];
	onSelect: (noteId:string) => void;
	onCancel: () => void;
}

const NoteSearchDialog: React.FC<Props> = (props:Props) => {
	const [query, setQuery] = useState('');
	// null means that no search has completed yet for the current query
	const [results, setResults] = useState<NoteSearchResult[]|null>(null);
	const [selectedIndex, setSelectedIndex] = useState(0);

	const hasQuery = !!query.trim();
	const showResults = hasQuery || props.listWithoutQuery;

	useEffect(() => {
		let cancelled = false;

		setResults(null);
		setSelectedIndex(0);

		if (!showResults) return;

		const timeoutId = setTimeout(async () => {
			let notes:NoteSearchResult[];
			try {
				notes = await props.search(query);
			} catch (error) {
				// For example if the search query is invalid. The "no results" message is displayed.
				logger.warn('Search failed:', query, error);
				notes = [];
			}
			if (cancelled) return;
			setResults(notes.filter(n => !props.excludedNoteIds.includes(n.id)).slice(0, maxNoteSearchResults));
		}, hasQuery ? 200 : 0);

		return () => {
			cancelled = true;
			clearTimeout(timeoutId);
		};
	}, [query]);

	const onKeyDown = (event:React.KeyboardEvent) => {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setSelectedIndex(i => Math.min(i + 1, (results?.length || 1) - 1));
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			setSelectedIndex(i => Math.max(i - 1, 0));
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (results?.[selectedIndex]) props.onSelect(results[selectedIndex].id);
		}
	};

	const renderResults = () => {
		if (!showResults) {
			return <Typography sx={{ py: 2 }} color="text.secondary">Type to search for a note</Typography>;
		}

		if (!results) return null;

		if (!results.length) {
			return <Typography sx={{ py: 2 }} color="text.secondary">{props.noResultsMessage}</Typography>;
		}

		return (
			<List dense className="note-search-results">
				{results.map((note, index) => (
					<ListItemButton
						key={note.id}
						selected={index === selectedIndex}
						onClick={() => props.onSelect(note.id)}
					>
						<ListItemText primary={note.title || 'Untitled'} />
					</ListItemButton>
				))}
			</List>
		);
	};

	return (
		<Dialog open={true} onClose={props.onCancel} fullWidth maxWidth="sm">
			<DialogTitle>{props.title}</DialogTitle>
			<DialogContent>
				<TextField
					autoFocus
					fullWidth
					margin="dense"
					placeholder={props.placeholder}
					value={query}
					onChange={event => setQuery(event.target.value)}
					onKeyDown={onKeyDown}
				/>
				{renderResults()}
			</DialogContent>
			<DialogActions>
				<Button onClick={props.onCancel}>Cancel</Button>
			</DialogActions>
		</Dialog>
	);
};

export default NoteSearchDialog;
