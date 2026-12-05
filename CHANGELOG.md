# v1.1.4

- Resolves #40: Allow collapsing stacks
- Resolves #54: Add setting to choose whether new cards are added at the top or bottom of the stack
- Resolves #59: Allow adding an existing note to a stack
- Resolves #70: Allow moving a card to another board
- Resolves #93: Allow inserting a link to a note in a card with "Link to note" (desktop only, requires a recent version of Joplin)
- Resolves #97: Add option to create a to-do from a card
- Resolves #100: Add a "Card maximum height" setting
- Resolves #107: Cards use the font of the "Viewer and Rich Text Editor font family" setting (desktop only)
- Fixes #58: Board is hard to scroll on touch devices
- Fixes #66: Allow creating a Kanban board on mobile
- Fixes #67: Card body shows wrong table of contents
- Fixes #69: Board font size follows the viewer font size on mobile
- Fixes #72: Tags not displayed on mobile
- Fixes #73: Inline-Math is shown duplicated
- Fixes #74: Cards are archived later than the configured delay
- Fixes #78: Dragged card jumps back when the board is filtered by tag
- Fixes #83: Board colours not updated when the app theme changes
- Fixes #87: Use both Ctrl+Enter and Enter to validate stack title field
- Fixes #91: Blank board when a card contains an invalid triple backtick block
- Fixes #96: Deleting a card linked to a note could not be undone
- Fixes #99: Stacks too wide with dynamic width when a card contains a long line of code
- Larger Save and Cancel buttons when editing a card on mobile
- Wrap long words in cards instead of cutting them off
- Fix infinite render loop when a card is added to the board

# v1.1.3

- Added option to display a card counter on each stack (enabled by default)
- Add support for Cmd or Ctrl + double-click on a card
- Resolves #41: Multi-window support in the desktop app
- Fixes #79: Tags only show on first instance of Card

# v1.1.2

- Fix auto-archiving
- Resolves #68: Newly created cards are empty instead of having the placeholder title "New card"
- Auto-archive: Remove old card hashes to avoid huge setting values being saved
- Do not process archive notes with auto-archiving

# v1.0.19

- Fixes #64: Archive is not created in a correct notebook
- Remove support for (broken) bi-directional note udpates
- Resolves #65: Allow showing or hiding the card body

# v1.0.18

- Fixed auto-archiving

# v1.0.17

- Fixes #60: Scrollbar is broken on card content
- Fixes #55: Using Duplicate on a Card from Note causes Uncaught Exception

# v1.0.16

- Resolves #45: Allow right-clicking on a link inside a card to copy it
- Resolves #47: Ask for confirmation when closing the editor would cause changes to be lost
- Resolves #52: Improved various components in dark theme
- Resolves #49: Make header of stacks sticky
- Resolves #48: Handle case where an external note is deleted
- Resolves #37: Change border of card when the date is due
- Resolves #43: If note is a to-do and is placed in the last stack, mark it as completed

# v1.0.15

- Fixes #31: Clicking Checkbox card with associated note crashes Kanban editor
- Fixes #32: Fixed card title top margin
- Resolves #33: Add support for filering by tag
- Resolves #44: Allow duplicating cards
- Made board comparison more reliable to avoid unnecessary save operations
- Display the number of cards that have been filtered out
- Resolves #39: Auto archive completed items

# v1.0.13

- Fixes #26: Opening a card in note while body is being edited loses the changes
- Improve rendering performance for large boards with many cards
- Resolves #23: Add due date to cards

# v1.0.12

- Resolves #14: Add support for mobile
- Resolves #17: Allow using notes as cards
- Render Markdown card titles as HTML
- Resolves #6: Add support for card colors and added option dialog for cards
- Resolves #24: Add option to set color to stack
- Resolves #22: Display tags associated with the cards
- Resolves #25: Add support for stack dynamic width
- Resolves #27: Allow drag and dropping a note on the board
- Add setting "Card double-click action"

# v1.0.11

- Fixes #13: Rendered links in cards are broken

# v1.0.10

- Add support for "Open in note" menu item, to edit the card content inside the Markdown or RTE editor
- Fixes #10: Clicking Checkbox affects multiple cards
- Fixed issue that could cause cards to be associated with the wrong stack
- Fixed issue with checkbox messaging

# v1.0.8

- Added more option to set validation of text and newlines
- Support links inside cards

# v1.0.7

- Allow running the Kanban board as an alternative editor
- Fixed logic of hidding/showing the panel while browsing notes
- Fixed styling
- Allow pressing the tab key on the mini-note editor
- Support checkboxes in kanban board

# v1.0.6

- Render card content as Markdown
- Make note and board two-way sync more robust and safer
- Do not update note if board has not changed

# v1.0.4

- Fixed horizontal scrolling
- Fixes #1: Display list bullets and numbers in cards
- Added settings for stack width and confirm key behaviour

# v1.0.3

- First release
