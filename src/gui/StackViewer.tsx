import * as React from "react";
import { useCallback, useState, useRef, useMemo, useEffect } from "react";
import { AppSettings, CardDoubleClickAction, ConfirmKey, NewlineKey, Platform, Stack } from "../utils/types";
import CardViewer, { EditorSubmitHandler as CardEditorSubmitEventHandler, DeleteEventHandler as CardDeleteEventHandler, EditorCancelHandler as CardEditorCancelHandler, EditorStartHandler as CardEditorStartEventHandler, CardHandler } from "./CardViewer";
import { Draggable, DraggableProvided, Droppable } from "@hello-pangea/dnd";
import ConfirmButtons from "./ConfirmButtons";
import useOnEditorKeyDown from "./hooks/useOnEditorKeyDown";
import KebabButton, { ItemClickEventHandler } from "./KebabButton";
import Button from "./Button";
import Logger from "@joplin/utils/Logger";

const logger = Logger.create('YesYouKan: StackViewer');

export interface TitleChangeEvent {
	stackId: string;
	title: string;
}

export interface StackEvent {
	stackId: string;
}

export interface StackDropEvent {
	stackId: string;
	noteIds: string[];
}

export interface AddCardEvent {
	stackId: string;
}

export type TitleChangeEventHandler = (event:TitleChangeEvent) => void;
export type StackEventHandler = (event:StackEvent) => void;
export type StackDropEventHandler = (event:StackDropEvent) => void;
export type AddCardEventHandler = (event:AddCardEvent) => void;

interface Props {
	value: Stack;
	index: number;
	confirmKey: ConfirmKey;
	newlineKey: NewlineKey;
	editedCardIds: string[];
	platform: Platform;
	isLast: boolean;
	dynamicWidth: number;
	showCardBody: boolean;
	onCardEditorStart: CardEditorStartEventHandler;
	onCardEditorSubmit: CardEditorSubmitEventHandler;
	onCardEditorCancel: CardEditorCancelHandler;
	onScrollToCard: CardHandler;
	onCreateNoteFromCard: CardHandler;
	onCreateTodoFromCard: CardHandler;
	onOpenAssociatedNote: CardHandler;
	onEditCardSettings: CardHandler;
	onTitleChange: TitleChangeEventHandler;
	onDuplicateCard: CardHandler;
	onMoveCardToBoard: CardHandler;
	onDelete: StackEventHandler;
	onEditSettings: StackEventHandler;
	onToggleCollapsed: StackEventHandler;
	onAddExistingNote: StackEventHandler;
	onAddCard: AddCardEventHandler;
	onDeleteCard: CardDeleteEventHandler;
	onDrop: StackDropEventHandler;
	cardDoubleClickAction: CardDoubleClickAction;
	cardDoubleClickAltAction: CardDoubleClickAction;
	appSettings: AppSettings;
	showCardCounter: boolean;
}

export default (props:Props) => {
	const [isEditing, setIsEditing] = useState<boolean>(false);
	const editorRef = useRef<HTMLInputElement>(null);
	const editorWrapperRef = useRef<HTMLDivElement>(null);
	// Set once the title has been saved or the edit cancelled, so that the field losing focus
	// afterwards, as it is removed, does not save the title again
	const editingEndedRef = useRef<boolean>(false);

	const stack = props.value;
	const isCollapsed = !!stack.settings?.collapsed;

	const onStartEditing = useCallback(() => {
		editingEndedRef.current = false;
		setIsEditing(true);
		requestAnimationFrame(() => editorRef.current.focus());
	}, []);

	const onToggleCollapsed = useCallback(() => {
		setIsEditing(false);
		props.onToggleCollapsed({ stackId: props.value.id });
	}, [props.onToggleCollapsed, props.value.id]);

	const onTitleDoubleClick = useCallback(() => {
		if (isCollapsed) {
			onToggleCollapsed();
		} else {
			onStartEditing();
		}
	}, [isCollapsed, onToggleCollapsed, onStartEditing]);

	// Also called when clicking somewhere else, or when the field loses focus. Otherwise the new title
	// would be left in the field without being saved, and it would be lost the next time the board is
	// loaded from the note (see issue #112).
	const onEditorSubmit = useCallback(() => {
		if (editingEndedRef.current || !editorRef.current) return;
		editingEndedRef.current = true;

		// An empty title is not saved, since "# " followed by nothing is not parsed as a stack, and
		// the cards of the stack would be moved to the previous one
		const title = editorRef.current.value.trim();
		if (title && title !== props.value.title) {
			props.onTitleChange({
				stackId: props.value.id,
				title,
			});
		}
		setIsEditing(false);
	}, [props.value, props.onTitleChange, props.value.id]);

	const onEditorCancel = useCallback(() => {
		editingEndedRef.current = true;
		setIsEditing(false);
	}, []);

	// Clicking on a card or a stack header does not take the focus away from the field, because they
	// are drag handles and the drag and drop library prevents the default action of `mousedown`. So
	// clicks are handled here, in addition to the field losing focus. A `click` is not emitted when
	// scrolling or dragging on a touch screen, so the title is not saved when doing this.
	useEffect(() => {
		if (!isEditing) return () => {};

		const onDocumentClick = (event:MouseEvent) => {
			if (editorWrapperRef.current?.contains(event.target as Node)) return;
			onEditorSubmit();
		};

		document.addEventListener('click', onDocumentClick, true);
		return () => {
			document.removeEventListener('click', onDocumentClick, true);
		};
	}, [isEditing, onEditorSubmit]);

	const onEditorKeyDown = useOnEditorKeyDown({
		onEditorSubmit,
		onEditorCancel,
		confirmKey: 'Enter',
		newlineKey: null,
		tabKeyEnabled: false,
	});

	const onDrop = useCallback<React.DragEventHandler>((event) => {
		const data = event.dataTransfer.getData('text/x-jop-note-ids');
		if (!data || !data.length) return;

		event.preventDefault();

		try {
			const noteIds = JSON.parse(data) as string[];

			props.onDrop({
				stackId: stack.id,
				noteIds,
			});
		} catch (error) {
			logger.error('Could not parse note IDs: ' + data, error);
		}
	}, [props.onDrop, stack.id]);

	const onDragOver = useCallback<React.DragEventHandler>((event) => {
		event.preventDefault(); 
	}, []);

	const onKebabItemClick = useCallback<ItemClickEventHandler>((event) => {
		if (event.itemId === 'edit') {
			onStartEditing();
		} else if (event.itemId === 'delete') {
			props.onDelete({ stackId: props.value.id });
		} else if (event.itemId === 'editSettings') {
			props.onEditSettings({ stackId: props.value.id });
		} else if (event.itemId === 'addExistingNote') {
			props.onAddExistingNote({ stackId: props.value.id });
		} else {
			throw new Error('Unknown item ID: ' + event.itemId);
		}
	}, [onStartEditing, props.value.id, props.onDelete, props.onEditSettings, props.onAddExistingNote]);

	const onAddCard = useCallback(() => {
		props.onAddCard({ stackId: props.value.id });
	}, [props.onAddCard, props.value.id]);

	const renderTitleCounter = () => {
		if (!props.showCardCounter) return null;
		return <div className="counter">({props.value.cards.length})</div>;
	}

	const renderTitle = () => {
		if (!isEditing) {
			return (
				<div className="title-wrapper">
					<h2 className="title">{props.value.title}</h2>
					{renderTitleCounter()}
				</div>
			);
		} else {
			return (
				<div className="title-wrapper" ref={editorWrapperRef}>
					<input type="text" onKeyDown={onEditorKeyDown} onBlur={onEditorSubmit} className="titleedit" defaultValue={props.value.title} ref={editorRef} />
					<ConfirmButtons className="buttons" showConfirm={false} onConfirm={onEditorSubmit} onCancel={onEditorCancel} />
				</div>
			);
		}
	}

	const renderHeadingButtons = () => {
		return (
			<div className="buttons">
				<Button title="Collapse stack" icon="angles-left" onClick={onToggleCollapsed} />
				<Button title="Add card" icon="plus" onClick={onAddCard} />
				<KebabButton
					menuItems={[
						{
							id: 'addExistingNote',
							label: 'Add existing note...',
						},
						{
							isDivider: true,
						},
						{
							id: 'edit',
							label: 'Edit',
						},
						{
							id: 'delete',
							label: 'Delete',
						},
						{
							isDivider: true,
						},
						{
							id: 'editSettings',
							label: 'Properties...',
						},
					]}
					onItemClick={onKebabItemClick}
				/>
			</div>
		);
	}

	const renderCards = () => {
		const output:React.JSX.Element[] = [];
		for (let [index, card] of props.value.cards.entries()) {
			output.push(<CardViewer
				onEditorStart={props.onCardEditorStart}
				onEditorSubmit={props.onCardEditorSubmit}
				onEditorCancel={props.onCardEditorCancel}
				onDelete={props.onDeleteCard}
				onScrollToCard={props.onScrollToCard}
				onCreateNoteFromCard={props.onCreateNoteFromCard}
				onCreateTodoFromCard={props.onCreateTodoFromCard}
				onOpenAssociatedNote={props.onOpenAssociatedNote}
				onEditSettings={props.onEditCardSettings}
				onDuplicate={props.onDuplicateCard}
				onMoveToBoard={props.onMoveCardToBoard}
				showCardBody={props.showCardBody}
				isLast={index === props.value.cards.length - 1}
				platform={props.platform}
				index={index}
				key={card.id}
				value={card}
				confirmKey={props.confirmKey}
				newlineKey={props.newlineKey}
				isEditing={props.editedCardIds.includes(card.id)}
				cardDoubleClickAction={props.cardDoubleClickAction}
				cardDoubleClickAltAction={props.cardDoubleClickAltAction}
				appSettings={props.appSettings}
			/>);
		}
		return output;
	}

	const stackClasses = useMemo(() => {
		const classes = ['stack'];

		if (stack.settings?.backgroundColor) {
			classes.push('background-' + stack.settings.backgroundColor);
		}

		if (props.dynamicWidth) {
			classes.push('-percent-width-' + props.dynamicWidth);
		}

		if (props.isLast) {
			classes.push('-last');
		}

		if (isCollapsed) {
			classes.push('-collapsed');
		}

		return classes;
	}, [stack.settings?.backgroundColor, props.dynamicWidth, props.isLast, isCollapsed]);

	const renderHeader = (dragHandleProps:DraggableProvided['dragHandleProps']) => {
		if (isCollapsed) {
			return (
				<div onDoubleClick={onTitleDoubleClick} className="stack-header" title={props.value.title} {...dragHandleProps}>
					<div className="buttons">
						<Button title="Expand stack" icon="angles-right" onClick={onToggleCollapsed} />
					</div>
					<div className="collapsed-title-wrapper">
						{renderTitleCounter()}
						<h2 className="title">{props.value.title}</h2>
					</div>
				</div>
			);
		}

		return (
			<div onDoubleClick={onTitleDoubleClick} className="stack-header" {...dragHandleProps}>
				{renderTitle()}
				{renderHeadingButtons()}
			</div>
		);
	}

	return (
		<Draggable draggableId={props.value.id} index={props.index}>
			{(provided, snapshot) => {
				let classes = stackClasses;
				if (snapshot.isDragging) classes.slice().push('-dragging');
				return (
					<div className={classes.join(' ')} {...provided.draggableProps} ref={provided.innerRef} onDrop={onDrop} onDragOver={onDragOver}>
						{renderHeader(provided.dragHandleProps)}
						<div className="droppablewrapper">
							<Droppable droppableId={props.value.id} type="card">
								{(provided, snapshot) => {
									const classes = ['cards'];
									if (snapshot.isDraggingOver) classes.push('-dragging-over');
									return (
										<div className={classes.join(' ')} {...provided.droppableProps} ref={provided.innerRef}>
											{/* A collapsed stack keeps an empty droppable area so that cards can still be dropped onto it */}
											{!isCollapsed && renderCards()}
											{provided.placeholder}
										</div>
									);
								}}
							</Droppable>
						</div>
					</div>
				);
			}}
		</Draggable>
	);
}