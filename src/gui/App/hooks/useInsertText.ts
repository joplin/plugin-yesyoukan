import { useCallback, useEffect, useRef } from "react";
import Logger from "@joplin/utils/Logger";

const logger = Logger.create('YesYouKan: useInsertText');

const isCardEditor = (element:EventTarget):element is HTMLTextAreaElement => {
	return element instanceof HTMLTextAreaElement && element.classList.contains('note-editor');
};

// Returns a function that inserts text in the card being edited, at the cursor position or in place
// of the selected text. It is used for the text that the app inserts in the editor, for example with
// "Link to note" (see issue #93).
//
// When the user opens "Link to note", the board loses the focus, so the text is inserted in the card
// editor that was focused last. If several cards are being edited, this is the one that the user was
// working on.
export default () => {
	const lastFocusedEditorRef = useRef<HTMLTextAreaElement|null>(null);

	useEffect(() => {
		const onFocusIn = (event:FocusEvent) => {
			if (isCardEditor(event.target)) lastFocusedEditorRef.current = event.target;
		};

		document.addEventListener('focusin', onFocusIn);
		return () => {
			document.removeEventListener('focusin', onFocusIn);
		};
	}, []);

	return useCallback((text:string) => {
		const editor = lastFocusedEditorRef.current;

		// The editor is removed from the document when the card is saved or the edit cancelled
		if (!editor || !editor.isConnected) {
			logger.info('No card is being edited - ignoring the inserted text');
			return;
		}

		editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
		editor.focus();
	}, []);
}
