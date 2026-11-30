import { char, sym, str, syms, emptyVector, type QValue } from './values'
import { matchAt, scanNumberVector, startsNumber, type Scanned } from './literals'
import { FIELD_NAMES } from './temporal/fields'

// The kinds of token the lexer produces.
export type TokenType =
  | 'literal' // a value written in the source: 5, 1 2 3, `a`b, "text", 2024.01.15
  | 'name' // a variable or keyword
  | 'verb' // an operator: + - * % = < > <= >= <> ~ ! , #
  | 'adverb' // / \ ' /: \: or ': directly after a verb or function
  | 'colon' // : (assignment)
  | 'semi' // ;
  | 'newline' // a statement break at a line end
  | 'system' // a system command at the start of a line: \t  \ts:5  \v  \l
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

// The characters that start an adverb: over/scan (/ and \) and each (').
const ADVERB_CHARS = "/\\'"
const VERB_CHARS = '+-*%=<>~!,#&|^$?@_.'
const TWO_CHAR_VERBS = ['<=', '>=', '<>']
// A name, optionally followed by a dot and a date/time part with no spaces: x  or  time.minute.
// Any other dot after a name stays the apply operator, as in x.1 or f.g.
const NAME_RE = new RegExp(`[A-Za-z][A-Za-z0-9_]*(?:\\.(?:${FIELD_NAMES.join('|')})(?![A-Za-z0-9_]))?`, 'y')
// A system command at the start of a line: \t, \t:5, \ts, \v, or the double \\.
const SYSTEM_COMMAND_RE = /\\(?:\\|[A-Za-z]+(?::\d+)?)/y
const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
const isLetter = (c: string | undefined): boolean => c !== undefined && /[A-Za-z]/.test(c)
// A newline counts as blank space too: a logical line may hold several physical lines.
const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === '\n'

// Repair iPad "smart punctuation" in a piece of code that lies outside any string literal:
// a curly single quote stands for ` or ', and a long dash for a minus sign.
const repairPunctuation = (code: string): string =>
  code
    .replace(/‘(?=[A-Za-z])/g, '`') // a left quote right before a letter is meant as a symbol: ‘sym
    .replace(/[‘’]/g, "'") // any other single curly quote is the each adverb
    .replace(/[—–]/g, '-')

// iPad "smart punctuation" turns " into curly quotes, ` into a left single quote and - into long dashes; turn them
// back, but only outside "..." strings, so the text inside a string stays exactly as typed.
// Curly double quotes that delimit a string become straight ones. Also unify line endings.
export function normalizeSource(src: string): string {
  let result = ''
  let code = '' // the stretch of code since the last string
  let closer = '' // the quote that ends the string being read ('' when outside a string)
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (closer === '') {
      if (c === '"' || c === '“') {
        result += `${repairPunctuation(code)}"` // a curly opening quote becomes a straight one
        code = ''
        closer = c === '“' ? '”' : '"' // a string opened with “ ends at ” (or at a straight ")
      } else code += c
    } else if (c === '\\' && i + 1 < src.length) {
      result += c + src[++i] // an escape such as \" keeps its second character and does not end the string
    } else if (c === '"' || c === closer) {
      result += '"'
      closer = ''
    } else result += c
  }
  return (result + repairPunctuation(code)).replace(/\r\n?/g, '\n')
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
    let i = this.lexSystemCommand(text, line, offset)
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

  // A line that starts with a backslash and a command name is a system command: one token.
  // Returns how many characters it used (0 when the line is not a system command).
  private lexSystemCommand(text: string, line: number, offset: number): number {
    const command = matchAt(SYSTEM_COMMAND_RE, text, 0)
    if (command === undefined) return 0
    this.push('system', command, offset, line)
    return command.length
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
      const name = matchAt(NAME_RE, text, i) as string
      this.push('name', name, at, line)
      return i + name.length
    }
    const twoChars = text.slice(i, i + 2)
    if (TWO_CHAR_VERBS.includes(twoChars)) {
      this.push('verb', twoChars, at, line)
      return i + 2
    }
    return this.lexSymbolChar(text, at, line, i)
  }

  private pushLiteral(text: string, i: number, scanned: Scanned, line: number, offset: number): number {
    this.push('literal', text.slice(i, scanned.end), offset + i, line, scanned.value)
    return scanned.end
  }

  // Single-character tokens: punctuation, verbs, adverbs, and anything invalid.
  private lexSymbolChar(text: string, at: number, line: number, i: number): number {
    const c = text[i]
    if ('([{'.includes(c)) this.push('open', c, at, line)
    else if (')]}'.includes(c)) this.push('close', c, at, line)
    else if (c === ';') this.push('semi', c, at, line)
    else if (c === ':') this.push('colon', c, at, line)
    else if (ADVERB_CHARS.includes(c)) {
      // an adverb character followed by a colon is one adverb: /: \: ':
      const adverb = text[i + 1] === ':' ? c + ':' : c
      this.push('adverb', adverb, at, line)
      return i + adverb.length
    }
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
