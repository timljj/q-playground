# q Playground

A browser-based playground for a **subset of the q language** (the language of kdb+).
Type q expressions on the left, see results on the right — scalars, lists and dictionaries as text, tables as HTML tables.

Everything runs **in your browser**. There is no server, no kdb+ installation, no licence and no external API.
It works on desktop browsers and on iPad (Safari or Chrome), and can be installed to the iPad home screen to work offline.

> **Status:** the interpreter and the UI (editor, console, symbol bar, presets, offline/installable PWA) are built and tested. The GitHub Pages deploy workflow is in `.github/workflows/deploy.yml`.

---

## Features

- **q interpreter written in TypeScript**
  - Strict right-to-left evaluation with no operator precedence: `2*3+4` is `14`, `(2*3)+4` is `10`.
  - Types: boolean, long, float, char/string, symbol, date, time, timestamp, lists, dictionaries, tables and keyed tables.
  - Vector arithmetic and comparison: `+ - * % = < > <= >= <>`.
  - Keywords: `til count first last sum avg min max raze enlist where flip neg`, plus `in`, `xbar` and `each`.
  - Adverbs: over `/` and scan `\`, including seeded forms such as `10+/1 2 3`.
  - Lambdas: `{x+y}` and `{[a;b] a*b}`.
  - q-SQL: `select`, `update` and `exec` with `where` and `by`, over sample `trade` and `quote` tables.
  - q-style errors: `'type`, `'length`, `'rank`, `'parse`, `'domain`, and `'nyi` for features that aren't implemented.
- **Editor**
  - Multiline scripts, with `/` comments.
  - Preset example scripts.
  - Ctrl/Cmd + Enter runs the selection, or the whole script if nothing is selected.
- **iPad-friendly UI**
  - A row of buttons for q symbols such as `` ` ; : [ ] { } ``.
  - Large Run buttons, so you don't need a hardware keyboard.
  - Smart quotes and long dashes (em and en) are turned back into straight quotes and `-`.
  - Your script is saved automatically.
- **Installable app (PWA)**
  - Add to Home Screen, opens full-screen, works offline.

## Packages used

| Package | What it does |
|---|---|
| `react`, `react-dom` (v19) | Builds the user interface out of components |
| `@types/react`, `@types/react-dom` (v19) | TypeScript type definitions for React, so the editor and compiler understand components, props and hooks |
| `typescript` (v7) | Adds static types to JavaScript and catches mistakes before the code runs |
| `vite` (v8), `@vitejs/plugin-react` (v6) | Dev server with instant reload, and the production build |
| `tailwindcss`, `@tailwindcss/vite` (v4) | Utility CSS classes for styling, generated at build time |
| `vite-plugin-pwa` (v2) | Makes the app installable and able to work offline |
| `vitest` (v5) | Runs unit tests |
| `jsdom` (v31) | A simulated browser for running UI tests outside a real browser |
| `@testing-library/react` (v16), `@testing-library/user-event` (v14), `@testing-library/jest-dom` (v8) | Render components in tests, simulate typing and clicking, and give readable checks like "is in the document" |

**External APIs:** none. The interpreter and the sample data are entirely local.

## Project structure

```
src/q/          the interpreter
  lexer.ts        source text → tokens
  parser.ts       tokens → syntax tree (right-to-left)
  evaluator.ts    runs the syntax tree
  builtins/       verbs, keywords and adverbs
  qsql.ts         select / update / exec
  keywords.ts     real q words we do not implement (they report 'nyi)
  format.ts       values → q-style text
  sampleData.ts   fixed trade and quote tables
  index.ts        public entry point: runScript()
src/ui/         React components
  Editor.tsx      textarea with a line-number gutter
  SymbolBar.tsx   tap-to-insert q symbols
  Toolbar.tsx     Run, Run selection, Reset, Clear and the examples menu
  Console.tsx     echoed input and output, newest at the bottom
  ValueView.tsx   picks a table or plain-text view for a value
  TableView.tsx   HTML table (sticky header, key divider, 100-row cap)
  textEdit.ts     pure helper that inserts text at the cursor
  storage.ts      autosave to localStorage, safe when storage is blocked
src/presets.ts  the example scripts
src/App.tsx     page layout and state
scripts/        make-icons.mjs (icon generator) and verify-pwa.mjs (PWA check)
public/icons/   generated PNG icons
tests/          interpreter tests, plus tests/ui/ for the interface
```

## Running locally

Requires [Node.js](https://nodejs.org/) (LTS). It is only needed for building and testing, not for using the app.

```bash
npm install        # install packages
npm run dev        # start the dev server, then open the printed URL
npm test           # run the tests
npm run build      # build the static site into dist/ (with manifest and service worker)
npm run icons      # regenerate the PNG icons in public/icons/
npm run verify:pwa # build, then check the manifest, icons and service worker
```

### Testing on an iPad during development

```bash
npm run dev -- --host
```

Then open `http://<your-computer's-local-IP>:5173` in Safari or Chrome on the iPad. Both devices must be on the same Wi-Fi.

## Syntax notes

- An indented line continues the previous line. Blank lines and comment lines in between are skipped, so `a:1 2` followed by an indented `3` gives `1 2 3`.
- A multiline lambda needs `;` between its statements, and its closing `}` must be indented, as in q. An unindented line starts a new statement, so one inside an open `{`, `(` or `[` reports `'parse`.
- `::` is the generic null. It prints nothing, and `f[]` passes it to a one-parameter function, so `{count x}[]` is 1. `::` can be stored, put in lists, compared with `~`, passed to functions and used as an index meaning everything (`1 2 3[::]`). Using `::` as a function, and global assignment `a::x`, report `'nyi`.
- `/` starts a comment. A line holding only `/` starts a block comment, and a line holding only `\` ends it.
- Outside a block comment, a line holding only `\` ends the script; everything after it is ignored.
- Write boolean vectors as `101b` (not `1 0 1b`).
- An undefined name reports its own name as the error, for example `'foo`. A real q keyword that this playground does not implement reports `'nyi`.
- `select … by` results are sorted ascending by key, as in q.

## Deployment

The site deploys to **GitHub Pages**: `https://<your-username>.github.io/q-playground/`.
The workflow is `.github/workflows/deploy.yml`. On every push to `main` (or when started by hand from the Actions tab) it runs `npm ci`, `npm test` and `npm run build`, then uploads `dist/` and deploys it with the official GitHub Pages actions. If any test fails, nothing is published.

**One-time setup:** in the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

### Install on iPad

Open the site, tap **Share → Add to Home Screen**. The app then opens full-screen and works offline.

## Known limitations

- This is a **subset** of q. A real q word that is not listed above raises `'nyi`; a name that does not exist reports itself (`'foo`).
- Longs are JavaScript numbers, so they are exact only up to 2^53.
- Timestamps are stored at millisecond precision and shown padded to nanoseconds.
- Converge (`f/` with a one-argument function) is not implemented and reports `'nyi`.
- `max` and `min` of an empty list return a null; real q returns an infinity.

## Licence

To be decided.
