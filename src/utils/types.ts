import { SettingItem, SettingItemType } from "../../api/types";

export interface Note {
	id: string;
	title: string;
	parent_id: string;
	body: string;
	todo_due: number;
	todo_completed: number;
	is_todo: number;
	deleted_time: number;
}

// Also the maximum page size of the Joplin data API
export const maxNoteSearchResults = 100;

export interface NoteSearchResult {
	id: string;
	title: string;
}

export interface Tag {
	id: string;
	title: string;
}

// IMPORTANT: Whenever changing the `Card` interface, don't forget to update `normalizeBoardForComparison()`
export interface Card {
	id: string;
	title: string;
	titleHtml?: string;
	body?: string;
	bodyHtml?: string;
	bodyHtmlHash?: string;
	settings?: CardSettings;
	tags?: Tag[];
	noteExists?: boolean;
	todo_due: number;
	todo_completed: number;
	is_todo: number;
	deleted_time?: number;
}

export interface Filters {
	tagIds: string[];
}

export const getDefaultFilters = ():Filters => {
	return {
		tagIds: [],
	}
}

export interface AppSettings {
	dateFormat: string;
	timeFormat: string;
	// "Viewer font size" setting - only available on mobile, null on desktop
	viewerFontSize: number|null;
	// "Viewer and Rich Text Editor font family" setting - only available on desktop, null on mobile.
	// An empty string means the default font.
	viewerFontFamily: string|null;
}

// Default value of the app "Viewer font size" setting. At this size the board uses the default
// font size, and it's scaled proportionally for other sizes.
export const defaultViewerFontSize = 16;

export const getDefaultAppSettings = ():AppSettings => {
	return {
		dateFormat: 'DD/MM/YYYY',
		timeFormat: 'HH:mm',
		viewerFontSize: null,
		viewerFontFamily: null,
	}
}

export interface Stack {
	id: string;
	title: string;
	cards: Card[];
	settings?: StackSettings;
}

export interface Board {
	noteId: string;
	stacks: Stack[];
	settings: BoardSettings;
}

export interface State {
	board: Board;
}

export type IpcMessageType =
	'getNote' | // This returns the note associated with the board
	'getNotes' | // This returns any number of notes
	'duplicateNote' |
	'updateNoteFromBoard' |
	'updateBoardFromNote' |
	'setNoteProps' |
	'isReady' |
	'getSettings' |
	'getAppSettings' |
	'getPluginAssetDir' |
	'renderBodies' |
	'openItem' |
	'cardMessage' |
	'scrollToCard' |
	'createNote' |
	'openNote' |
	'deleteNote' |
	'getTags' |
	'searchNotes' |
	'pickNoteWithGotoAnything' |
	'getBoards' |
	'moveCardToBoard' |
	'setNoteCheckbox' |
	'shouldUseDarkColors' |
	'insertText'; // Sent to the webview: inserts text in the card being edited

export interface IpcMessage {
	type: IpcMessageType;
	value?: any;
}

export interface OnMessageMessage {
	message: IpcMessage;
}

type WebviewApiOnMessageHandler = (message:OnMessageMessage) => void;

export interface WebviewApi {
	postMessage<T>(message:IpcMessage): Promise<T>;
	onMessage(handler:WebviewApiOnMessageHandler);
	menuPopupFromTemplate(template:any[]);
}

export const emptyBoard = ():Board => {
	return {
		noteId: '',
		settings: {},
		stacks: [],
	}
}

export const settingSectionName = 'yesYouKan';

export type ValidationKey = 'Enter' | 'Shift+Enter' | 'Ctrl+Enter' | 'Cmd+Enter';
export type ConfirmKey = ValidationKey;
export type NewlineKey = ValidationKey;
export enum CardDoubleClickAction {
	openInBoard = 'openInBoard',
	openInNote = 'openInNote',
}
export enum CardInsertLocation {
	Top = 'top',
	Bottom = 'bottom',
}

// boardId: cardId: Date in ms
export type LastStackAddedDates = Record<string, Record<string, number>>;

// The card maximum height is relative to this font size, which is the default font size on desktop
export const cardMaxHeightBaseFontSize = 12;
export const defaultCardMaxHeight = 240;

export interface PluginSettings {
	stackWidth?: number;
	confirmKey?: ConfirmKey;
	newlineKey?: NewlineKey;
	stackDynamicWidth?: boolean;
	cardDoubleClickAction?: CardDoubleClickAction;
	cardDoubleClickAltAction?: CardDoubleClickAction;
	autoArchiveDelayDays?: number;
	lastStackAddedDates?: LastStackAddedDates;
	archiveNoteId?: string; // Deprecated in favor of archiveNoteIds
	archiveNoteIds?: string;
	markAsCompletedLastStackCards?: boolean;
	showCardBody?: boolean;
	cardInsertLocation?: CardInsertLocation;
	showCardCounter?: boolean;
	cardMaxHeight?: number;
}

export interface CardSettings {
	backgroundColor?: string;
}

export interface StackSettings {
	backgroundColor?: string;
	collapsed?: boolean;
}

export interface BoardSettings extends PluginSettings {
	filters?: Filters;
}

export type PluginSettingItems = Record<keyof PluginSettings, SettingItem>;
export type BoardSettingItems = Record<keyof BoardSettings, SettingItem>;
export type CardSettingItems = Record<keyof CardSettings, SettingItem>;
export type StackSettingItems = Record<keyof StackSettings, SettingItem>;

export type SettingItems = PluginSettingItems | CardSettingItems | StackSettingItems | BoardSettingItems;

export const pluginSettingItems:PluginSettingItems = {
	stackWidth: {
		label: 'Stack width',
		type: SettingItemType.Int,
		public: true,
		value: 270,
		section: settingSectionName,
	},

	confirmKey: {
		label: 'Confirm key',
		description: 'Press this key to confirm the text you just entered in the card title or body.',
		type: SettingItemType.String,
		isEnum: true,
		public: true,
		value: 'Enter',
		options: {
			'Enter': 'Enter',
			'Shift+Enter': 'Shift+Enter',
			'Ctrl+Enter': 'Ctrl+Enter',
			'Cmd+Enter': 'Cmd+Enter',
		},
		section: settingSectionName,
	},

	newlineKey: {
		label: 'Newline key',
		description: 'Press this key to enter a newline in the card body.',
		type: SettingItemType.String,
		isEnum: true,
		public: true,
		value: 'Shift+Enter',
		options: {
			'Enter': 'Enter',
			'Shift+Enter': 'Shift+Enter',
			'Ctrl+Enter': 'Ctrl+Enter',
			'Cmd+Enter': 'Cmd+Enter',
		},
		section: settingSectionName,
	},

	stackDynamicWidth: {
		label: 'Enable stack dynamic width',
		description: 'When this is enabled, the width of the stacks is changed dynamically to fit the whole window',
		type: SettingItemType.Bool,
		value: false,
		public: true,
		section: settingSectionName,
	},

	cardDoubleClickAction: {
		label: 'Card double-click action',
		type: SettingItemType.String,
		isEnum: true,
		public: true,
		value: CardDoubleClickAction.openInBoard,
		options: {
			[CardDoubleClickAction.openInBoard]: 'Open in board',
			[CardDoubleClickAction.openInNote]: 'Open in note',
		},
		section: settingSectionName,
	},

	cardDoubleClickAltAction: {
		label: 'Card double-click action with modifier key',
		description: 'Action to perform when double-clicking a card while holding Cmd (macOS) or Ctrl (Windows/Linux)',
		type: SettingItemType.String,
		isEnum: true,
		public: true,
		value: CardDoubleClickAction.openInNote,
		options: {
			[CardDoubleClickAction.openInBoard]: 'Open in board',
			[CardDoubleClickAction.openInNote]: 'Open in note',
		},
		section: settingSectionName,
	},

	autoArchiveDelayDays: {
		label: 'Auto-archive cards in the right-most stack after (days)',
		description: 'Archived cards are moved to an archive board that is automatically created. Set the delay to 0 to disable the feature.',
		type: SettingItemType.Int,
		public: true,
		value: 0,
		section: settingSectionName,
	},

	lastStackAddedDates: {
		label: '',
		type: SettingItemType.Object,
		public: false,
		value: 0,
		section: settingSectionName,
	},

	// Deprecated in favor of archiveNoteIds
	archiveNoteId: {
		label: '',
		type: SettingItemType.String,
		public: false,
		value: '',
		section: settingSectionName,
	},

	archiveNoteIds: {
		label: '',
		type: SettingItemType.String,
		public: false,
		value: '',
		section: settingSectionName,
	},

	markAsCompletedLastStackCards: {
		label: 'Mark as completed to-do cards that are dropped in the last stack',
		type: SettingItemType.Bool,
		public: true,
		value: true,
		section: settingSectionName,
	},

	showCardBody: {
		label: 'Show card body',
		type: SettingItemType.Bool,
		public: true,
		value: true,
		section: settingSectionName,
	},

	cardInsertLocation: {
		label: 'New card placement',
		type: SettingItemType.String,
		isEnum: true,
		public: true,
		value: CardInsertLocation.Bottom,
		options: {
			[CardInsertLocation.Top]: 'Top of stack',
			[CardInsertLocation.Bottom]: 'Bottom of stack',
		}
	},
		
	showCardCounter: {
		label: 'Show card counter',
		type: SettingItemType.Bool,
		public: true,
		value: true,
		section: settingSectionName,
	},

	cardMaxHeight: {
		label: 'Card maximum height',
		description: 'In pixels, at the default font size - the height changes along with the font size. The content of taller cards can be scrolled. Set to 0 for no limit.',
		type: SettingItemType.Int,
		public: true,
		value: defaultCardMaxHeight,
		minimum: 0,
		section: settingSectionName,
	},
};

export const cardSettingItems:CardSettingItems = {
	'backgroundColor': {
		label: 'Background colour',
		type: SettingItemType.String,
		public: true,
		value: '',
		section: settingSectionName,
	},
}

export const stackSettingItems:StackSettingItems = {
	'backgroundColor': {
		label: 'Background colour',
		type: SettingItemType.String,
		public: true,
		value: '',
		section: settingSectionName,
	},

	// Toggled from the stack header rather than from the properties dialog
	'collapsed': {
		label: 'Collapsed',
		type: SettingItemType.Bool,
		public: false,
		value: false,
		section: settingSectionName,
	},
}

export const boardSettingItems:BoardSettingItems = {
	filters: {
		label: 'Filters',
		type: SettingItemType.Object,
		public: false,
		value: '',
	},

	...pluginSettingItems,
}

export interface RenderResultPluginAsset {
	source: string;
	name: string;
	mime: string;
	path: string;

	// For built-in Mardown-it plugins, the asset path is relative (and can be
	// found inside the @joplin/renderer package), while for external plugins
	// (content scripts), the path is absolute. We use this property to tell if
	// it's relative or absolute, as that will inform how it's loaded in various
	// places.
	pathIsAbsolute: boolean;
}

export interface RenderResult {
	html: string;
	pluginAssets: RenderResultPluginAsset[];
	cssStrings: string[];
}

export type Platform = 'desktop' | 'mobile'; 

export interface CardToRender {
	source: 'note' | 'card',
	noteId: string;
	cardTitle: string;
	cardBody: string;
}

export interface RenderedCard {
	title: RenderResult;
	body: RenderResult;
	noteExists: boolean;
	todo_due: number;
	todo_completed: number;
	is_todo: number;
	deleted_time: number;
}
