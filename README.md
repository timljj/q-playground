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
  - Types: boolean, byte (`0x0f`), short (`1h`), int (`1i`), long, real (`1.5e`), float, char/string, symbol, and the temporal types month (`2024.01m`), date, minute (`09:30`), second (`09:30:00`), time (`09:30:00.000`), timespan (`0D09:30:00.000000000`) and timestamp (`2024.01.15D09:30:00.123456789`, nanoseconds), plus lists, dictionaries, tables and keyed tables. `type` returns the q type code as a short (`-7h` for a long atom).
  - Nulls and infinities of every type (`0N 0Nh 0n 0Np`, `0W -0W 0Wi 0w`); `max` and `min` of nothing give `-0W` and `0W`.
  - Cast and tok with `$`: `` `int$1.7 ``, `"i"$x`, `6h$x`, `` `date$ts ``, `"I"$"42"`, `"D"$"2024.01.15"`, `` `$"abc" `` (leading and trailing blanks are removed), and the parts `` `year`mm`dd`hh`uu`ss$x ``. A list of types on the left casts once per type: ``(`int;"i";6h)$10`` gives `10 10 10i`, and `"BXH"$("42";"42";"42")` reads each string with its own letter. The same as a call: ``$[`int;1.7]``.
  - Times can be written without separators when read with tok: `"T"$"123456789"` is `12:34:56.789`. A clock vector can take a type letter at the end: `13:30 20:00t`.
  - Floats print with 7 significant digits like q (`1e+08`, `1e-07`, `1234568`). A float vector gets the `f` suffix only when every item is whole (`1 2f`, but `1 2 0n`).
  - Vector arithmetic and comparison: `+ - * % = < > <= >= <>`.
    - Short arithmetic gives an int (`1h+1h` is `2i`), as the type matrices on code.kx.com show; so do `sum`, `sums`, `prd` and `prds` of shorts and booleans. `sums` treats a null as 0 and `prds` and `prd` treat a null as 1. `sum` also adds timespans.
    - Floats are compared with q's tolerance of 2^-43, so `(1+1e-13)=1` is `1b`. It applies to `= < > <= >= ~`, `differ` and `within`; `distinct`, `in`, `group` and sorting stay exact.
    - A char compares as its character code against a number (`"a"<98` is `1b`).
    - Different temporal types compare through the matrix on code.kx.com (a date with a timestamp, a minute with a second, a timestamp with a time ...), so `select from trade where time within 09:30 09:31` works. A pair q does not support, such as a date with a time, gives `'type`.
    - Dates take part in arithmetic with times: `2024.01.15+09:30` is a timestamp, and `2000.11.22 - 03:44:55.666` is `2000.11.21D20:15:04.334000000`.
  - Keywords: `til count first last sum avg min max raze enlist where flip neg`, plus `in`, `xbar` and `each`/`peach`.
  - `in` tests each atom of the left side against a simple list (`1 5 in 1 2 3` is `10b`). When the right side is a general list with a list among its items, the left side is tested as one whole item, matching type-sensitively like `~`: `1 2 in (1 2;9)` is `1b` and `1 2 in ((1 2;3 4);9)` is `0b`.
  - `enlist` of a dictionary with symbol keys is a one-row table, and `enlist[a;b;c]` with several arguments is a list of them.
  - Lists print one item per line. A one-item list starts with a comma (`enlist 1 2` is `,1 2`), a list of symbol vectors such as ``2 4#`Arthur`Steve`Dennis`` prints aligned names without backticks, and a list of strings inside a list prints on one line (`2 3 4#"a"` is two rows of `"aaaa" "aaaa" "aaaa"`).
  - ``` `week$ ``` gives the Monday on or before a date or timestamp, as a date (``` `week$2024.05.08 ``` is `2024.05.06`). A month has no week and gives `'type`.
  - Empty vectors give the same result type as non-empty ones (`neg 0#1b` and `deltas 0#1h` are empty int vectors), and a pair that is invalid for non-empty vectors, such as ``(0#`a)+1``, gives the same `'type`.
  - More keywords: `not abs sqrt exp log floor ceiling signum reciprocal mod div xexp xlog`, `key value keys cols type null string`, `asc desc iasc idesc reverse distinct group rotate`, `except inter union cross within sublist cut`, `sums prds maxs mins prd deltas ratios differ fills avgs all any med dev var`, and the text words `lower upper trim ltrim rtrim like ss sv vs`.
  - Operators: `&` lesser/and, `|` greater/or, `^` fill, `?` find, roll and deal, `@` apply and index, `.` apply with a list and index at depth, `_` drop, cut and delete key. Monadic `&` is `where` and monadic `|` is `reverse`.
  - Cond `$[c;t;f]` and `$[c1;t1;c2;t2;else]`, evaluated lazily, so recursion such as `f:{$[x<1;1;x*f x-1]}` works.
  - Adverbs: over `/` and scan `\` (seeded forms such as `10+/1 2 3` and `10{x+y}/1 2 3`), converge `f/x`, do `3 f/x`, while `(10>)f/x`, each `'`, each-left `\:`, each-right `/:` and each-prior `':`.
  - Assignment: `a[0]:5`, `d[`k]:v`, compound `x+:1` and `a[0]+:1`, and global `a::x` inside lambdas.
  - `::` as the identity function (`::[5]`), empty lambdas `{}` (they return `::`) and empty list items `(1;;3)`.
  - Lambdas: `{x+y}` and `{[a;b] a*b}`.
  - q-SQL: `select`, `update`, `exec` and `delete` with `where` and `by`, over sample `trade` and `quote` tables.
    - `update ... by` writes each group's result onto its rows; `exec from t` gives the last row as a dictionary.
    - `exec` shapes follow code.kx.com: one unnamed column is a plain list, a named column or several columns a dictionary, and `exec sum v by g from t` a dictionary from each group key to its result (`exec sum size by s:sym from trade` has a table as its keys and prints one row per key: a header `s   |`, a rule, then `AAPL| 1735` and so on). `exec c1, c2 by 0b from t` returns a table.
    - `delete c1,c2 from t` drops columns, `delete from t where ...` drops rows, and ``delete ... from `t`` changes the variable itself (also for dictionaries).
    - The virtual column `i` is the original row number; `select[n]`, `select[-n]`, `select[m n]`, `select[>col]` and `select[n;>col]` limit or order the rows.
    - A `where 0b` clause (a single boolean) keeps no rows, and `where 1b` keeps all of them, so `select from t where 0b` is an empty table with the same columns.
    - Dot notation takes parts out of temporal values and columns, also inside q-SQL: `t.hh`, `t.mm`, `t.ss`, `t.minute`, `t.second`, `t.date`, `t.time`, `t.month`, `t.year`, so `select by 5 xbar time.minute from trade` makes five-minute bars. `xbar` takes an integer width on every temporal type (`5 xbar 11:03` is `11:00`), and a timespan width on a timespan or timestamp (`0D00:00:05 xbar 0D00:00:12` is `0D00:00:10.000000000`). A timespan width on a clock type (minute, second, time) is not implemented.
  - Keyed tables: lookup by key (``kt`b``, ``kt[(`x;2)]`` for several key columns, or ``kt([] k:`a`b)``), `first`/`last` of a table (a row dictionary), `xkey`, `key`, `value`, `keys`, `0!` and `1!`. `xkey` and `keys` also take a table by name: `` `sym xkey `trade `` keys the variable `trade` in place and returns `` `trade ``.
    - A keyed table stays keyed after `update`, `delete` and a `select` whose rows map one-to-one to the source rows (unconfirmed against real q). A `select` with an aggregate and no `by`, such as `select sum v from kt`, always gives a plain one-row table, whatever the row count.
  - `sums` and `prds` of int vectors keep the int type (`sums 1 2 3i` is `1 3 6i`); booleans, bytes and shorts widen to int.
  - `til` takes a boolean, short, int or long (`til 1b` is `,0`).
  - System commands at the start of a line: `\t expr`, `\t:n expr` (milliseconds, measured with the browser clock), `\ts expr` (milliseconds and 0 bytes, because a browser cannot measure memory), `\v` (variables, not functions) and `\a` (tables). `\l` and any other command report `'nyi`; browsers cannot load script files.
  - Dates: years 0001 to 9999 (a date outside that range shows as `0000.00.00`); a negative minute, second or time has one leading minus (`-00:30`).
  - Null symbols and spaces show as blanks inside tables and dictionaries (not `0N`).
  - q-style errors: `'type`, `'length`, `'rank`, `'parse`, `'domain`, `'wsfull`, `'limit`, `'stack` (runaway recursion only) and `'nyi` for features that aren't implemented.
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

**Config files for tooling (not runtime packages):**

| File | What it does |
|---|---|
| `.npmrc` | Sets `ignore-scripts=true`, so no dependency can run install scripts on your machine (your own `npm run` scripts still work) |
| `.github/dependabot.yml` | Tells GitHub's Dependabot to open one weekly pull request for GitHub Actions updates and one for npm updates |
| `package.json` `overrides` | Forces a patched `glob` (v14) inside `workbox-build`, a dependency of `vite-plugin-pwa`, to fix an `npm audit` warning |

**External APIs:** none. The interpreter and the sample data are entirely local.

## Project structure

```
src/q/          the interpreter
  lexer.ts        source text → tokens
  parser.ts       tokens → syntax tree (right-to-left)
  evaluator.ts    runs the syntax tree
  builtins/       verbs, keywords and adverbs
  qsql/           select / update / exec / delete (one file each), grouping for by, shared helpers
  system.ts       system commands such as \t and \v
  keywords.ts     real q words we do not implement (they report 'nyi)
  literals.ts     reads number-like literals: 42, 1h, 0x0f, 0Wi, 2024.01m, 09:30, 0D01:00 ...
  limits.ts       the longest list we build ('wsfull / 'limit beyond it)
  types/info.ts   one table of facts per type: code, letter, storage, null and infinity
  temporal/       calendar maths and the parsers for dates and times
  display/        text for floats, nulls/infinities and temporal values
  truth.ts        what counts as true in $[...] and while-iteration
  format.ts       values → q-style text
  sampleData.ts   fixed trade and quote tables
  errorText.ts    the q error text for anything thrown (a real stack overflow is 'stack, other RangeErrors 'limit)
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
tests/          interpreter tests (roundA, roundB, roundC and roundFix folders), tests/verify/ (independent
                reviewer tests written from code.kx.com) and tests/ui/ for the interface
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
- `::` is the generic null. It prints nothing, and `f[]` passes it to a one-parameter function, so `{count x}[]` is 1. `::` can be stored, put in lists, compared with `~`, passed to functions and used as an index meaning everything (`1 2 3[::]`). `::[x]` is the identity function, and `a::x` assigns the global `a` (inside a lambda too).
- `/` starts a comment. A line holding only `/` starts a block comment, and a line holding only `\` ends it.
- Outside a block comment, a line holding only `\` ends the script; everything after it is ignored.
- The iPad keyboard's smart punctuation is undone before parsing: curly double quotes become `"`, long dashes become `-`, and a left single curly quote directly before a letter becomes a backtick (so `t:‘sym` is the symbol `` `sym ``). Any other single curly quote becomes the each quote `'`.
- Write boolean vectors as `101b`. The form `1 0 1b` is also read as `101b` (unconfirmed against real q).
- An undefined name reports its own name as the error, for example `'foo`. A real q keyword that this playground does not implement reports `'nyi`.
- `select … by` results are sorted ascending by key, as in q.

## Deployment

The site deploys to **GitHub Pages**: `https://<your-username>.github.io/q-playground/`.
The workflow is `.github/workflows/deploy.yml`. On every push to `main` (or when started by hand from the Actions tab) it runs two jobs:

1. **build** (read-only access): `npm ci --ignore-scripts`, `npm test`, `npm run typecheck` and `npm run build`, then uploads `dist/` as the Pages artifact.
2. **deploy** (the only job allowed to publish): waits for `build` and deploys the artifact with the official GitHub Pages actions.

If any test fails, nothing is published. Splitting the jobs means the code that installs and runs npm packages never holds the permission to publish.

**One-time setup:** in the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.

### Install on iPad

Open the site, tap **Share → Add to Home Screen**. The app then opens full-screen and works offline.

## Security

- **No backend, no data collection.** The site is static files. It has no server, accounts, analytics or network calls of its own, so there is nothing to collect and nothing to leak.
- **Your code stays in your browser, and q never becomes JavaScript.** The q interpreter lexes, parses and evaluates your script itself. It never calls `eval` or `new Function`, so a script cannot run arbitrary JavaScript.
- **Content-Security-Policy (CSP).** `index.html` has a CSP `<meta>` tag that tells the browser to load scripts, styles, images and the service worker only from this site, and to block inline scripts, `eval`, plugins and form submissions. `base-uri 'self'` does not block `<base>` tags; it stops one from pointing the page's relative URLs at another site. GitHub Pages cannot send HTTP headers, so a meta tag is the only option; that is also why `frame-ancestors`, `report-uri` and `sandbox` are left out (browsers ignore them in a meta tag). `npm run verify:pwa` fails if the built page contains an inline script, which the policy would block.
- **GitHub Actions are pinned to commit SHAs.** A tag such as `v7` can be moved by the action's owner; a full commit SHA cannot. The version is kept in a comment, and Dependabot proposes updates weekly.
- **Dependency install scripts are blocked** by `.npmrc` (`ignore-scripts=true`) and by `npm ci --ignore-scripts` in the workflow. Everything builds and tests without them.
- **Shared storage on github.io.** Pages sites under the same `github.io` account share one origin, so your autosaved script lives in `localStorage` that your other project sites can also read. Do not put secrets in the editor. The saved script is only ever put back into the editor; it is never run automatically.
- **`npm audit`:** 0 vulnerabilities as of 2026-12-02 (run `npm audit` to check). It first reported 4 moderate warnings (`glob` and `minimatch`, pulled in by `workbox-build` through `vite-plugin-pwa`). The `overrides` entry in `package.json` swaps in the patched `glob` v14; the build, tests and PWA check all pass with it. Remove the override once `workbox-build` depends on a patched `glob` itself.

## Differences from real q

This is a subset of q written for learning. A real q word that is not implemented raises `'nyi`; a name that does not exist reports itself (`'foo`). The list below is what you may notice when you compare it with a real kdb+ session.

### Can't fix

- **Longs are not exact 64-bit integers.** They are JavaScript numbers, exact only up to 2^53, and a long infinity (`0W`) is stored as the JavaScript `Infinity`. So it stays infinite in arithmetic, and `0W<0We` is `0b` here. Int and short infinities do behave like q's integers (`0Wi+5i` wraps). Timestamps and timespans are BigInt nanoseconds and are exact.
- **`\l` (load a script file)** reports `'nyi`: a browser cannot read files from disk.

### Unconfirmed against real q

The documentation on code.kx.com is silent or unclear on these, so the playground made a choice. Treat them as guesses.

- Invalid temporal literals such as `2024.02.30` or `25:00:00` give the null of their type.
- `1 0 1b` reads as `101b`, and a type letter at the end of a number vector (`1 2 3h`) applies to the whole vector.
- A cast that is out of range wraps (``short$70000`` is `4464h`, ``byte$256`` is `0x00`); an infinity cast to another type gives that type's infinity (``int$0w`` is `0Wi`), and a null gives its null.
- A float cast to a whole-number type rounds halves up (`2.5` gives `3`).
- A fraction of four or more digits after `hh:mm:ss.` makes a timespan, not a time.
- `.mm` on a timestamp gives the month (on a time, minute, second or timespan it gives the minute). The dotted names `.date .time .minute .second .month` are not in the docs I could read.
- A select or by column named like a field (`time.minute`) is called by the field name (`minute`).
- A repeated explicit column name gets a numeric suffix (`v`, `v1`); a value column with the same name as a by column raises `'dup names for cols/groups`.
- `exec` with a named column or several columns and a `by` gives a keyed table.
- `exec` from an empty table gives a row of nulls, and so does `first` of an empty table.
- `delete` of a column that does not exist is ignored.
- Keyed tables stay keyed after `update`, `delete` and `select` without `by`, except when a column is an aggregate (then the result is a plain table). A `select` that keeps as many rows as the table but is not one-to-one, such as `select distinct v from kt`, also stays keyed.
- `xkey` with an unknown column gives `'type`, and with every column as key `'domain`. `xkey` and `keys` given a table name look only at global variables.
- A keyed lookup with a table of keys matches the key columns by position.
- `\t N` times the expression N times instead of setting a timer, `\ts` reports 0 bytes, `\v` lists every variable including the sample tables, and `\a` lists plain tables only (not keyed ones).
- Cond `$[c;t;f]` treats numeric zero as false and any other atom as true; a test that is not an atom gives `'type`. A two-argument `$[a;b]` is a cast.
- Converge, do and while loops stop with `'limit` after 100000 steps, where real q would run on. Float converge compares with a relative tolerance of 1e-14.
- Index assignment returns the assigned value, and an out-of-range index gives `'length`.
- `key` of a plain table gives an empty symbol list.
- `all` and `any` accept boolean, long and float lists (non-zero is true).
- Lists longer than 20 million items give `'wsfull` (an infinite length gives `'limit`) so a browser tab does not crash. Real q's limit depends on memory.
- A lambda directly after a bare name is that name's argument (``type {x}``), after any other value it is infix (`10{x+y}/1 2`). `(+)` in brackets is a value, not a call.
- `neg` of a boolean or byte is an int, and an ill-formed number text read with tok gives the null of the type.

### Like q but not identical

- Roll and deal (`?`) use the browser's `Math.random`, so q's random sequence and the `\S` seed do not match.
- `\t` measures the speed of your browser, not of a kdb+ server. `peach` runs on one thread, exactly like `each`.

### Not implemented

These report `'nyi` or `'type`:

- Types: datetime (z), guid and enum.
- Namespaces, and attributes (`` `s# ``).
- `exec ... by` with no columns, the trap `@[f;x;h]` and `.[f;x;h]`, and elided amend paths such as `a[;0]:5`.
- Dotted names such as `.z.p` or `.q.til` are not supported: the name is reported as undefined (`'p`, `'q`).
- `sv` and `vs` with symbols.
- Some cells of the add and subtract type tables: a month with a timespan or a clock type, a date or timestamp added to its own type (`p+p`, `d+d`), and taking rows of a keyed table by a key table (`([]s:`a`b)#kt`).
- Trigonometry (`sin cos tan asin acos atan`), `inv`, `mmu`, `lsq`, and the moving and paired statistics (`mavg mcount mmax mmin msum ema cor cov scov svar sdev wavg wsum`).
- Joins and table words: `aj ej ij lj pj uj wj ungroup upsert insert meta xasc xdesc xcol xcols xgroup xrank fby`.
- `rank prev next xprev`, `ssr`, `set get`, `eval parse reval`, `system`, `tables views show rand`, and the control words `if do while`.
- Files, handles and the like (`hopen hclose read0 read1 save load csv ...`).
- The full list is in `src/q/keywords.ts`.

## Licence

To be decided.
