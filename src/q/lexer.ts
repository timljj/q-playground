import {
  atom, long, float, bool, sym, char, vec, str, syms, emptyVector,
  type QAtom, type QType, type QValue,
} from './values'

// The kinds of token the lexer produces.
export type TokenType =
  | 'literal' // a value written in the source: 5, 1 2 3, `a`b, "text", 2024.01.15
  | 'name' // a variable or keyword
  | 'verb' // an operator: + - * % = < > <= >= <> ~ ! , #
  | 'adverb' // / or \ directly after a verb or function
  | 'colon' // : (assignment)
  | 'semi' // ;
  | 'newline' // a statement break at a line end
  | 'open' // ( [ {
  | 'close' // ) ] }
  | 'error' // text that is not valid q
  | 'eof' // always the last token

export interface Token {
  type: TokenType
  text: string // the exact source text of the token
  start: number // offset of the first character in the (normalized) source
  end: number // offset just after the last character
  line: number // 1-based line number
  value?: QValue // only for literals
}

const MS_PER_DAY = 86_400_000
const Q_EPOCH_MS = Date.UTC(2000, 0, 1)

const VERB_CHARS = '+-*%=<>~!,#&|^$?@_.'
const TWO_CHAR_VERBS = ['<=', '>=', '<>']
const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
const isLetter = (c: string | undefined): boolean => c !== undefined && /[A-Za-z]/.test(c)
// A newline counts as blank space too: a logical line may hold several physical lines.
const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === '\n'

// iPad "smart punctuation" turns " into curly quotes and - into long dashes; turn them back.
// Also unify line endings.
export function normalizeSource(src: string): string {
  return src
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .replace(/\r\n?/g, '\n')
}

// ---------- number-like literals ----------

// Regular expressions with the sticky flag `y` only match exactly at `lastIndex`,
// which lets us test "does a date start right here?" without slicing the string.
const TIMESTAMP_RE = /\d{4}\.\d{2}\.\d{2}D\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?/y
const DATE_RE = /\d{4}\.\d{2}\.\d{2}(?![\d.])/y
const TIME_RE = /\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?/y
const BOOLEAN_RE = /[01]+b(?![A-Za-z0-9_])/y
const LONG_NULL_RE = /0N(?![A-Za-z0-9_])/y
const FLOAT_NULL_RE = /0n(?![A-Za-z0-9_])/y
// Digits with an optional fraction (`1.` and `.5` are allowed), an optional exponent
// (`1e3`, `1.5e-3`) and an optional trailing f.
const NUMBER_RE = /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?f?/y

// Run a sticky regex at a position; returns the matched text or undefined.
function matchAt(re: RegExp, text: string, index: number): string | undefined {
  re.lastIndex = index
  return re.exec(text)?.[0]
}

const daysFromCivil = (y: number, m: number, d: number): number =>
  (Date.UTC(y, m - 1, d) - Q_EPOCH_MS) / MS_PER_DAY

// "09:30:00.123" -> milliseconds since midnight (fraction padded or cut to 3 digits).
function parseTimeMs(text: string): number {
  const [clock, fraction = ''] = text.split('.')
  const [h, m, s = '0'] = clock.split(':')
  const ms = Number(fraction.padEnd(3, '0').slice(0, 3))
  return Number(h) * 3_600_000 + Number(m) * 60_000 + Number(s) * 1000 + ms
}

const parseDateDays = (text: string): number => {
  const [y, m, d] = text.split('.').map(Number)
  return daysFromCivil(y, m, d)
}

interface Scanned {
  value: QValue
  end: number
}

// Read one number-like literal starting at `index` (a digit, a . before a digit, or a - before either).
function scanNumber(text: string, index: number): Scanned | null {
  const negative = text[index] === '-'
  const start = negative ? index + 1 : index
  const sign = negative ? -1 : 1

  const timestamp = matchAt(TIMESTAMP_RE, text, start)
  if (timestamp) {
    const [datePart, timePart] = timestamp.split('D')
    const ms = parseDateDays(datePart) * MS_PER_DAY + parseTimeMs(timePart)
    return { value: atom('timestamp', sign * ms), end: start + timestamp.length }
  }
  const dateText = matchAt(DATE_RE, text, start)
  if (dateText) return { value: atom('date', sign * parseDateDays(dateText)), end: start + dateText.length }
  const timeText = matchAt(TIME_RE, text, start)
  if (timeText) return { value: atom('time', sign * parseTimeMs(timeText)), end: start + timeText.length }

  const bits = matchAt(BOOLEAN_RE, text, start)
  if (bits && !negative) {
    const items = [...bits.slice(0, -1)].map(Number) // drop the trailing b, one 0/1 per digit
    return { value: items.length === 1 ? bool(items[0]) : vec('boolean', items), end: start + bits.length }
  }
  const longNull = matchAt(LONG_NULL_RE, text, start)
  if (longNull) return { value: long(NaN), end: start + 2 }
  const floatNull = matchAt(FLOAT_NULL_RE, text, start)
  if (floatNull) return { value: float(NaN), end: start + 2 }

  const number = matchAt(NUMBER_RE, text, start)
  if (!number) return null
  const isFloat = /[.ef]/.test(number) // a fraction, an exponent or a trailing f makes a float
  const n = sign * parseFloat(number) // parseFloat ignores a trailing f
  return { value: isFloat ? float(n) : long(n), end: start + number.length }
}

const JOINABLE: QType[] = ['long', 'float', 'date', 'time', 'timestamp']
const isNumeric = (t: QType): boolean => t === 'long' || t === 'float'
const canJoin = (a: QType, b: QType): boolean => a === b || (isNumeric(a) && isNumeric(b))

// Read a number literal, then keep absorbing space-separated numbers of a
// compatible type so `1 2 3` becomes one vector token.
function scanNumberVector(text: string, index: number): Scanned | null {
  const first = scanNumber(text, index)
  if (!first || first.value.tag !== 'atom' || !JOINABLE.includes(first.value.type)) return first

  const atoms: QAtom[] = [first.value]
  let end = first.end
  for (;;) {
    let next = end
    while (isSpace(text[next])) next++
    if (next === end || !startsNumber(text, next)) break // need at least one space, then a number
    const scanned = scanNumber(text, next)
    const item = scanned?.value
    if (!scanned || !item || item.tag !== 'atom' || !canJoin(atoms[0].type, item.type)) break
    atoms.push(item)
    end = scanned.end
  }
  if (atoms.length === 1) return first
  const anyFloat = atoms.some((a) => a.type === 'float')
  const type: QType = anyFloat ? 'float' : atoms[0].type // a float anywhere makes them all float
  return { value: vec(type, atoms.map((a) => a.value)), end }
}

// ---------- strings and symbols ----------

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\' }

// Read a "..." literal. Returns null when the closing quote is missing.
function scanString(text: string, index: number): Scanned | null {
  let chars = ''
  let i = index + 1 // skip the opening quote
  while (i < text.length) {
    const c = text[i]
    if (c === '\n') return null // a string cannot run across lines
    if (c === '"') {
      // One character is a char atom in q; anything else (including empty) is a string.
      const value = chars.length === 1 ? char(chars) : chars.length === 0 ? emptyVector('char') : str(chars)
      return { value, end: i + 1 }
    }
    if (c === '\\' && i + 1 < text.length) {
      const escaped = ESCAPES[text[i + 1]]
      chars += escaped ?? c + text[i + 1] // unknown escapes are kept as written
      i += 2
    } else {
      chars += c
      i++
    }
  }
  return null
}

const SYMBOL_NAME_RE = /[A-Za-z0-9_.]*/y

// Read `a`b`c as one token: one symbol atom, or a symbol vector for several.
function scanSymbols(text: string, index: number): Scanned {
  const names: string[] = []
  let i = index
  while (text[i] === '`') {
    const name = matchAt(SYMBOL_NAME_RE, text, i + 1) ?? ''
    names.push(name)
    i += 1 + name.length
  }
  return { value: names.length === 1 ? sym(names[0]) : syms(names), end: i }
}

// ---------- the tokenizer ----------

// Whether a number literal could start at `i`: a digit or `.5`, either one optionally after a `-`.
function startsNumber(text: string, i: number): boolean {
  const at = text[i] === '-' ? i + 1 : i
  return isDigit(text[at]) || (text[at] === '.' && isDigit(text[at + 1]))
}

// Whether a `-` here begins a negative literal (as opposed to subtraction).
function minusStartsNumber(previous: Token | undefined, spaceBefore: boolean): boolean {
  if (spaceBefore || !previous) return true
  return ['open', 'semi', 'newline', 'colon', 'verb', 'adverb'].includes(previous.type)
}

// How many newline characters `text` has from index `from` up to (not including) `to`.
const countNewlines = (text: string, from: number, to: number): number =>
  text.slice(from, to).split('\n').length - 1

class Lexer {
  readonly tokens: Token[] = []
  depth = 0 // how many brackets are open: newlines inside them do not end a statement

  push(type: TokenType, text: string, start: number, line: number, value?: QValue): void {
    this.tokens.push({ type, text, start, end: start + text.length, line, value })
    if (type === 'open') this.depth++
    if (type === 'close') this.depth = Math.max(0, this.depth - 1)
  }

  // Mark an unindented line that appears while a bracket is still open as an error,
  // then end the broken statement so the lines after it are read on their own.
  abandonOpenBrackets(firstChar: string, offset: number, line: number): void {
    this.push('error', firstChar, offset, line)
    this.depth = 0
    this.push('newline', String.fromCharCode(10), offset, line)
  }

  // Lex one logical line (physical lines joined by '\n'). `line` is the 1-based number of its
  // first physical line and `offset` is where it begins in the whole source.
  lexLine(text: string, line: number, offset: number): void {
    let i = 0
    let tokenLine = line // the physical line that index `i` is on
    let counted = 0 // how much of `text` we have already scanned for newlines
    while (i < text.length) {
      const c = text[i]
      if (isSpace(c)) {
        i++
        continue
      }
      const spaceBefore = i === 0 || isSpace(text[i - 1])
      if (c === '/' && spaceBefore) {
        // a comment runs to the end of its physical line; the newline itself is then skipped as a space
        const newline = text.indexOf('\n', i)
        i = newline === -1 ? text.length : newline
        continue
      }
      tokenLine += countNewlines(text, counted, i)
      counted = i
      i = this.lexToken(text, i, tokenLine, offset, spaceBefore)
    }
  }

  // Lex one token at `i` and return the index just after it.
  private lexToken(text: string, i: number, line: number, offset: number, spaceBefore: boolean): number {
    const c = text[i]
    const at = offset + i
    const previous = this.tokens.at(-1)

    if (startsNumber(text, i) && (isDigit(c) || minusStartsNumber(previous, spaceBefore))) {
      const scanned = scanNumberVector(text, i)
      if (scanned) return this.pushLiteral(text, i, scanned, line, offset)
    }
    if (c === '`') return this.pushLiteral(text, i, scanSymbols(text, i), line, offset)
    if (c === '"') {
      const scanned = scanString(text, i)
      if (scanned) return this.pushLiteral(text, i, scanned, line, offset)
      this.push('error', text.slice(i), at, line) // unterminated string: the rest of the line is bad
      return text.length
    }
    if (isLetter(c)) {
      const name = matchAt(/[A-Za-z][A-Za-z0-9_]*/y, text, i) as string
      this.push('name', name, at, line)
      return i + name.length
    }
    const twoChars = text.slice(i, i + 2)
    if (TWO_CHAR_VERBS.includes(twoChars)) {
      this.push('verb', twoChars, at, line)
      return i + 2
    }
    return this.lexSymbolChar(c, at, line, i)
  }

  private pushLiteral(text: string, i: number, scanned: Scanned, line: number, offset: number): number {
    this.push('literal', text.slice(i, scanned.end), offset + i, line, scanned.value)
    return scanned.end
  }

  // Single-character tokens: punctuation, verbs, adverbs, and anything invalid.
  private lexSymbolChar(c: string, at: number, line: number, i: number): number {
    if ('([{'.includes(c)) this.push('open', c, at, line)
    else if (')]}'.includes(c)) this.push('close', c, at, line)
    else if (c === ';') this.push('semi', c, at, line)
    else if (c === ':') this.push('colon', c, at, line)
    else if (c === '/' || c === '\\') this.push('adverb', c, at, line)
    else if (VERB_CHARS.includes(c)) this.push('verb', c, at, line)
    else this.push('error', c, at, line)
    return i + 1
  }
}

// A line that starts with a space or tab (and has content) continues the previous code line.
const isContinuation = (line: string): boolean => isSpace(line[0]) && line.trim() !== ''

// Blank lines and comment lines are ignored when deciding what a line continues.
const isIgnorable = (line: string): boolean => line.trim() === '' || line.trimStart().startsWith('/')

// One logical line: a code line plus the indented lines that continue it.
interface LogicalLine {
  text: string // the physical lines joined by '\n' (skipped blank and comment lines are blanked out)
  line: number // 1-based number of the first physical line
  offset: number // where it starts in the whole source
}

// Replace every character except newlines with a space, so offsets and line counts stay the same.
const blankOut = (text: string): string => text.replace(/[^\n]/g, ' ')

// Group the source into logical lines. A lone \ line (outside a block comment) ends the script.
function groupLines(src: string): LogicalLine[] {
  const groups: LogicalLine[] = []
  let offset = 0
  let inBlockComment = false

  for (const [index, text] of src.split('\n').entries()) {
    const lineOffset = offset
    offset += text.length + 1 // +1 for the newline character we split on
    const isLoneBackslash = text.trimEnd() === '\\'
    if (isLoneBackslash && !inBlockComment) break // a lone \ outside a block comment exits the script
    if (inBlockComment) {
      inBlockComment = !isLoneBackslash // a lone \ line closes the block
    } else if (text.trimEnd() === '/') {
      inBlockComment = true // a lone / line opens a block comment
    } else if (!isIgnorable(text)) {
      const current = groups.at(-1)
      if (current && isContinuation(text)) {
        // keep the ignored lines in between as blanks so every character stays at its original offset
        const skipped = src.slice(current.offset + current.text.length, lineOffset)
        current.text += blankOut(skipped) + text
      } else {
        groups.push({ text, line: index + 1, offset: lineOffset })
      }
    }
  }
  return groups
}

// Turn source text into tokens. Never throws: bad text becomes 'error' tokens
// so the parser can report 'parse only for the statement that contains it.
export function tokenize(src: string): Token[] {
  const source = normalizeSource(src)
  const lexer = new Lexer()
  const groups = groupLines(source)

  groups.forEach(({ text, line, offset }, index) => {
    // In q an unindented line starts a new statement, so it cannot sit inside an open bracket.
    if (lexer.depth > 0) lexer.abandonOpenBrackets(text[0], offset, line)
    lexer.lexLine(text, line, offset)
    // a statement break after every logical line except the last, unless a bracket is still open
    if (index < groups.length - 1 && lexer.depth === 0) {
      lexer.push('newline', '\n', offset + text.length, line)
    }
  })

  lexer.push('eof', '', source.length, groups.at(-1)?.line ?? 1)
  return lexer.tokens
}
