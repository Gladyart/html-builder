# HTML Builder — Electron prototype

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

