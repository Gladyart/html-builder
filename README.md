# HTML Builder — Electron prototype v0.2

General-purpose local visual HTML layout builder with optional reusable HTML components.

## Run
Requires Node.js 20+ and npm. Extract the source archive, then run:

```bash
npm install
npm start
```

## Project format
- **Save project** defaults to `document.htmlproj`. It is UTF-8 JSON, not a binary format.
- **Open project** supports `.htmlproj`, `.json`, and legacy `.kbproj` from v0.1.
- Project schema: `{ "format": "html-builder", "version": 1, "html": "<div>...</div>" }`.
- **Export HTML** produces a `.html` file; it is not an editable project snapshot.
- Existing CSS classes in the included optional component templates are preserved for compatibility.

## Undo, redo, and recovery
- Undo and redo buttons (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z) track committed structural, property, source, and rich-text changes.
- Up to 80 document snapshots are kept in memory per open document.
- Unsaved edits are periodically captured to local browser storage after each committed change; on next launch, the user can recover or discard them.
- Saving a .htmlproj clears the unsaved indicator and recovery copy. Exporting HTML does not mark the project saved.
- The Properties sidebar chevron is now anchored to the grid boundary instead of overlapping the preview.
- Recovery is local to this installation and not a substitute for saving project files.
