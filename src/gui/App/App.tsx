import * as React from "react";
import { useCallback, useState, useMemo, useRef, useEffect } from "react";
import { Board, defaultViewerFontSize, Filters, NoteSearchResult, Note, WebviewApi, emptyBoard, getDefaultFilters } from "../../utils/types";
import StackViewer, { StackDropEventHandler, StackEvent, StackEventHandler } from "../StackViewer";
import { DragDropContext, Droppable, OnDragEndResponder } from "@hello-pangea/dnd";
import { ThemeProvider } from "@mui/material";
import Toolbar from '../Toolbar';
import setupFontAwesome from "../../utils/setupFontAwesome";
import SettingsDialog from "../config/Dialog";
import { darkBackgroundColors, lightBackgroundColors } from "../../utils/colors";
import getTheme from "./utils/getTheme";
import useHistory from "./hooks/useHistory";
import useCardContentRendering from "./hooks/useCardContentRendering";
import { AfterSetNoteAction, DialogConfig } from "./utils/types";
import useCardHandler from "./hooks/useCardHandler";
import useStackHandler from "./hooks/useStackHandler";
import useRendererEvents from "./hooks/useRendererEvents";
import useDarkMode from "./hooks/useDarkMode";
import useThemeChange from "./hooks/useThemeChange";
import usePlatform from "./hooks/usePlatform";
import useEffectiveBoardSettings from "./hooks/useEffectiveBoardSettings";
import useNoteSync from "./hooks/useNoteSync";
import useInsertText from "./hooks/useInsertText";
import useOnCreateNoteFromCard from "./hooks/useOnCreateNoteFromCard";
import useOnScrollToCard from "./hooks/useOnScrollToCard";
import useOnOpenAssociatedNote from "./hooks/useOnOpenAssociatedNote";
import useOnDragEnd from "./hooks/useOnDragEnd";
import useStyle from "./hooks/useStyle";
import useToolbarButtons from "./hooks/useToolbarButtons";
import Logger from "@joplin/utils/Logger";
import useOnStackDrop from "./hooks/useOnStackDrop";
import useAppSettings from "./hooks/useAppSettings";
import FilterDialog from "../filter/Dialog";
import useCardTags from "./hooks/useCardTags";
import { applyFilters } from "../../utils/filters";
import { produce } from "immer";
import useContextMenu from "./hooks/useContextMenu";
import useHandleLastStackDrop from "./hooks/useHandleLastStackDrop";
import NoteSearchDialog from "../NoteSearchDialog";
import useOnMoveCardToBoard from "./hooks/useOnMoveCardToBoard";
import { getAllNoteIds } from "../../utils/board";

declare var webviewApi: WebviewApi;

const logger = Logger.create('YesYouKan: App');

setupFontAwesome();


export default () => {
	const [board, setBoard] = useState<Board>(emptyBoard());
	const afterSetNoteAction = useRef<AfterSetNoteAction|null>(null);
	const [dialogConfig, setDialogConfig] = useState<DialogConfig|null>(null);
	const [filterDialogShown, setFilterDialogShown] = useState(false);
	const [noteSearchStackId, setNoteSearchStackId] = useState<string|null>(null);
	
	const { board: filteredBoard, totalCardCount: filterTotalCardCount, visibleCardCount: filterVisibleCardCount } = useMemo(() => {
		return applyFilters(board);
	}, [board]);

	const effectiveBoardSettings = useEffectiveBoardSettings({
		board,
		webviewApi,
	});

	const { history, pushUndo, clearUndo, onUndoBoard, onRedoBoard } = useHistory({ 
		board,
		setBoard,
	});

	const { cssStrings, pluginAssets } = useCardContentRendering({
		board,
		setBoard,
		webviewApi,
	});

	const [pluginAssetDir, setPluginAssetDir] = useState<string>('');

	// Fetch the plugin asset directory path on mount
	useEffect(() => {
		const fetchPluginAssetDir = async () => {
			const dir = await webviewApi.postMessage<string>({ type: 'getPluginAssetDir' });
			setPluginAssetDir(dir);
		};
		void fetchPluginAssetDir();
	}, []);

	// Load plugin assets (CSS files like KaTeX) as external stylesheets.
	// These are loaded via file:// URLs from the pluginAssetDir.
	useEffect(() => {
		if (!pluginAssetDir) return;

		const loadedLinks: HTMLLinkElement[] = [];

		for (const asset of pluginAssets) {
			if (asset.mime !== 'text/css') continue;

			// Check if already loaded
			const existingLink = document.querySelector(`link[data-plugin-asset="${asset.name}"]`);
			if (existingLink) continue;

			// Construct file:// URL using the pluginAssetDir
			// asset.name is the relative path like "katex/katex.css"
			const url = `file://${pluginAssetDir}/${asset.name}`;

			const link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = url;
			link.setAttribute('data-plugin-asset', asset.name);
			document.head.appendChild(link);
			loadedLinks.push(link);
		}

		return () => {
			for (const link of loadedLinks) {
				link.remove();
			}
		};
	}, [pluginAssets, pluginAssetDir]);

	const {
		editedCardIds,
		onCardEditorStart,
		onCardChange,
		onEditCardSettings,
		onDeleteCard,
		onCardEditorCancel,
		onAddCard,
		onDuplicateCard,
	} = useCardHandler({
		board,
		pushUndo,
		setBoard,
		setDialogConfig,
		webviewApi,
		cardInsertLocation: effectiveBoardSettings.cardInsertLocation,
	});

	const {
		onEditStackSettings,
		onStackTitleChange, 
		onStackDelete,
		onToggleStackCollapsed,
		onAddStack,
	} = useStackHandler({
		board,
		pushUndo,
		setBoard,
		setDialogConfig,
	});

	useRendererEvents({
		webviewApi,
		setBoard,
	});

	const platform = usePlatform();

	const themeKey = useThemeChange();
	const theme = useMemo(() => getTheme(), [themeKey]);
	const isDarkMode = useDarkMode({ webviewApi, themeKey });

	const backgroundColors = useMemo(() => {
		return isDarkMode ? darkBackgroundColors : lightBackgroundColors;
	}, [isDarkMode]);

	const onInsertText = useInsertText();

	useNoteSync({
		setBoard,
		webviewApi,
		afterSetNoteAction,
		board,
		clearUndo,
		onInsertText,
	});

	const { onCreateNoteFromCard, onCreateTodoFromCard } = useOnCreateNoteFromCard({
		afterSetNoteAction,
		board,
		setBoard,
		webviewApi,
	});

	const onScrollToCard = useOnScrollToCard({
		board,
		webviewApi,
	});

	const onOpenAssociatedNote = useOnOpenAssociatedNote({
		board,
		webviewApi,
	});

	const onDragEnd = useOnDragEnd({
		board,
		visibleBoard: filteredBoard,
		pushUndo,
		setBoard,
	});

	useHandleLastStackDrop({
		board,
		setBoard,
		markAsCompletedLastStackCards: effectiveBoardSettings.markAsCompletedLastStackCards,
		webviewApi,
	});

	const onStackDrop = useOnStackDrop({
		board,
		setBoard,
		webviewApi,
	});

	const appSettings = useAppSettings({ webviewApi });

	const appStyle = useStyle({
		backgroundColors,
		cssStrings,
		stackDynamicWidth: effectiveBoardSettings.stackDynamicWidth,
		stackWidth: effectiveBoardSettings.stackWidth,
		cardMaxHeight: effectiveBoardSettings.cardMaxHeight,
		// On desktop, the cards use the app "Viewer and Rich Text Editor font family" setting, since
		// they are rendered Markdown like the note viewer
		cardFontFamily: appSettings.viewerFontFamily,
		// On mobile, follow the app "Viewer font size" setting
		fontScale: appSettings.viewerFontSize ? appSettings.viewerFontSize / defaultViewerFontSize : 1,
	});

	// The callback can wait for a long time while the GotoAnything dialog is open, so it reads the
	// latest drop handler (and therefore the latest board) through a ref.
	const onStackDropRef = useRef(onStackDrop);
	onStackDropRef.current = onStackDrop;
	const boardRef = useRef(board);
	boardRef.current = board;

	const onAddExistingNote = useCallback<StackEventHandler>(async (event) => {
		if (platform === 'desktop') {
			try {
				const noteId = await webviewApi.postMessage<string|null>({ type: 'pickNoteWithGotoAnything' });
				if (!noteId) return;

				// GotoAnything lists all the notes, so tell the user why these ones cannot be added. The
				// search dialog used on mobile does not list them.
				if (noteId === boardRef.current.noteId) {
					alert('A board cannot be added to itself.');
				} else if (getAllNoteIds(boardRef.current).includes(noteId)) {
					alert('This note is already on the board.');
				} else {
					void onStackDropRef.current({ stackId: event.stackId, noteIds: [noteId] });
				}
				return;
			} catch (error) {
				logger.warn('Could not use GotoAnything - falling back to the search dialog:', error);
			}
		}

		setNoteSearchStackId(event.stackId);
	}, [platform]);

	const { moveCardId, onMoveCardToBoard, searchBoards, onMoveCardCancel, onMoveCardSelect } = useOnMoveCardToBoard({
		board,
		webviewApi,
		setBoard,
		clearUndo,
	});

	const searchNotes = useCallback((query:string) => {
		return webviewApi.postMessage<NoteSearchResult[]>({ type: 'searchNotes', value: query });
	}, []);

	const onNoteSearchCancel = useCallback(() => {
		setNoteSearchStackId(null);
	}, []);

	const onNoteSearchSelect = useCallback((noteId:string) => {
		setNoteSearchStackId(null);
		// Same as dropping the note on the stack
		void onStackDrop({ stackId: noteSearchStackId, noteIds: [noteId] });
	}, [noteSearchStackId, onStackDrop]);

	const onFilter = useCallback(() => {
		setFilterDialogShown(true);
	}, []);

	const toolbarButtons = useToolbarButtons({
		historyRedoLength: history.redo.length,
		historyUndoLength: history.undo.length,
		filterTotalCardCount,
		filterVisibleCardCount,
		onAddStack,
		onRedoBoard,
		onUndoBoard,
		onFilter,
	});

	const cardTags = useCardTags({ board });

	const onSettingsDialogClose = useCallback(() => {
		setDialogConfig(null);
	}, []);

	useContextMenu({
		webviewApi,
	});

	const renderStacks = () => {
		// Collapsed stacks have a fixed width so they don't take part in the dynamic width calculation
		const expandedStackCount = board.stacks.filter(s => !s.settings?.collapsed).length;
		const dynamicWidth = effectiveBoardSettings.stackDynamicWidth ? expandedStackCount : 0;

		const output:React.JSX.Element[] = [];
		for (let [index, stack] of filteredBoard.stacks.entries()) {
			output.push(<StackViewer
				onDelete={onStackDelete}
				onTitleChange={onStackTitleChange}
				onCardEditorStart={onCardEditorStart}
				onCardEditorSubmit={onCardChange}
				onCardEditorCancel={onCardEditorCancel}
				onScrollToCard={onScrollToCard}
				onCreateNoteFromCard={onCreateNoteFromCard}
				onCreateTodoFromCard={onCreateTodoFromCard}
				onOpenAssociatedNote={onOpenAssociatedNote}
				onEditCardSettings={onEditCardSettings}
				onAddCard={onAddCard}
				onDeleteCard={onDeleteCard}
				onDuplicateCard={onDuplicateCard}
				onMoveCardToBoard={onMoveCardToBoard}
				onEditSettings={onEditStackSettings}
				onToggleCollapsed={onToggleStackCollapsed}
				onAddExistingNote={onAddExistingNote}
				showCardBody={effectiveBoardSettings.showCardBody}
				onDrop={onStackDrop}
				isLast={index === board.stacks.length - 1}
				dynamicWidth={dynamicWidth}
				key={stack.id}
				appSettings={appSettings}
				value={stack}
				platform={platform}
				index={index}
				confirmKey={effectiveBoardSettings.confirmKey}
				newlineKey={effectiveBoardSettings.newlineKey}
				editedCardIds={editedCardIds}
				cardDoubleClickAction={effectiveBoardSettings.cardDoubleClickAction}
				cardDoubleClickAltAction={effectiveBoardSettings.cardDoubleClickAltAction}
				showCardCounter={effectiveBoardSettings.showCardCounter}
			/>);
		}
		return output;
	}

	const renderSettingsDialog = () => {
		if (!dialogConfig) return;

		return (
			<SettingsDialog
				title={dialogConfig.title}
				settingItems={dialogConfig.settingItems}
				settings={dialogConfig.settings}
				onClose={onSettingsDialogClose}
				onSave={dialogConfig.onSave}
				backgroundColor={backgroundColors}
				isDarkMode={isDarkMode}
			/>
		);
	}

	const renderFilterDialog = () => {
		if (!filterDialogShown) return;

		const uniqueTags = Array.from(
			new Map(Object.values(cardTags).flat().map(tag => [tag.id, tag])).values()
		);
		
		return (
			<FilterDialog
				onCancel={() => {
					setFilterDialogShown(false);
				}}
				onSave={(filters:Filters) => {
					setFilterDialogShown(false);
					setBoard(produce(board, draft => {
						draft.settings.filters = filters;
					}));
				}}
				tags={uniqueTags}
				filters={board.settings.filters}
			/>
		);
	}

	const renderNoteSearchDialog = () => {
		if (!noteSearchStackId) return null;

		return (
			<NoteSearchDialog
				title="Add existing note"
				placeholder="Search notes"
				search={searchNotes}
				listWithoutQuery={false}
				noResultsMessage="No matching notes"
				excludedNoteIds={[board.noteId, ...getAllNoteIds(board)]}
				onSelect={onNoteSearchSelect}
				onCancel={onNoteSearchCancel}
			/>
		);
	}

	const renderMoveCardDialog = () => {
		if (!moveCardId) return null;

		return (
			<NoteSearchDialog
				title="Move card to board"
				placeholder="Search boards"
				search={searchBoards}
				listWithoutQuery={true}
				noResultsMessage="No other board found"
				excludedNoteIds={[board.noteId]}
				onSelect={onMoveCardSelect}
				onCancel={onMoveCardCancel}
			/>
		);
	}

	return (
		<ThemeProvider theme={theme}>
			<div className="app">
				<style>{appStyle}</style>
				{renderSettingsDialog()}
				{renderFilterDialog()}
				{renderNoteSearchDialog()}
				{renderMoveCardDialog()}
				<Toolbar buttons={toolbarButtons}/>
				<div className="stacks">
					<DragDropContext onDragEnd={onDragEnd}>
						<Droppable droppableId="all" direction="horizontal" type="column">
							{(provided) => {
								return (
									<div className="stacks-inner" ref={provided.innerRef}>
										{renderStacks()}
										{provided.placeholder}
									</div>
								);
							}}
						</Droppable>
					</DragDropContext>
				</div>
			</div>
		</ThemeProvider>
	);
}