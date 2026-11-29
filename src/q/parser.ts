import { QError } from './errors'
import { normalizeSource, tokenize, type Token } from './lexer'
import type { ColumnSpec, Node } from './ast'
import { list, nil } from './values'

// ---------- program structure ----------

// One top-level statement. Parsing is lazy (`parse`) so that a syntax error in
// a later statement does not stop earlier statements from running.
export interface Statement {
  source: string // the statement's original text
  line: number // 1-based line where it starts
  silent: boolean // true when it ended with an explicit `;` (q then prints nothing)
  parse: () => Node
}

const fail = (): never => {
  throw new QError('parse') // every syntax problem is reported as 'parse
}

// Keywords that behave as infix verbs: `3 in x`, `5 xbar x`, `f each x`.
const INFIX_KEYWORDS = ['in', 'xbar', 'each']
const QSQL_KEYWORDS = ['select', 'update', 'exec']
const IMPLICIT_PARAMS = ['x', 'y', 'z']

interface StatementTokens {
  tokens: Token[]
  silent: boolean
}

// Cut the token stream at newlines and at top-level semicolons.
function splitStatements(tokens: Token[]): StatementTokens[] {
  const statements: StatementTokens[] = []
  let current: Token[] = []
  let depth = 0
  const finish = (silent: boolean): void => {
    if (current.length > 0) statements.push({ tokens: current, silent })
    current = []
  }
  for (const token of tokens) {
    if (token.type === 'eof') break
    if (token.type === 'open') depth++
    if (token.type === 'close') depth = Math.max(0, depth - 1)
    if (token.type === 'newline') finish(false)
    else if (token.type === 'semi' && depth === 0) finish(true)
    else current.push(token)
  }
  finish(false)
  return statements
}

export function parseProgram(src: string): Statement[] {
  const source = normalizeSource(src)
  return splitStatements(tokenize(source)).map(({ tokens, silent }) => ({
    source: source.slice(tokens[0].start, tokens[tokens.length - 1].end),
    line: (tokens.find((t) => t.type === 'error') ?? tokens[0]).line, // a bad token's line is where the error is
    silent,
    parse: () => new Parser(tokens, source).parseWhole(),
  }))
}

// Parse a single expression (used by tests and handy for tooling).
export function parseExpression(src: string): Node {
  const first = parseProgram(src)[0]
  return first ? first.parse() : fail()
}

// ---------- the parser ----------

const isAt = (t: Token, type: Token['type'], text?: string): boolean =>
  t.type === type && (text === undefined || t.text === text)

class Parser {
  private readonly tokens: Token[]
  private readonly source: string
  private pos = 0

  constructor(tokens: Token[], source: string) {
    const last = tokens[tokens.length - 1]
    // Append an end-of-input marker so the parser never reads past the array.
    this.tokens = [...tokens, { type: 'eof', text: '', start: last.end, end: last.end, line: last.line }]
    this.source = source
  }

  // ----- token helpers -----
  private peek(): Token {
    return this.tokens[this.pos]
  }

  private next(): Token {
    const token = this.tokens[this.pos]
    if (token.type !== 'eof') this.pos++ // stay on eof once reached
    return token
  }

  private expectClose(char: string): void {
    if (!isAt(this.next(), 'close', char)) fail()
  }

  // An expression stops at a separator, a closing bracket or the end of input.
  private atExpressionEnd(): boolean {
    return ['eof', 'semi', 'newline', 'close'].includes(this.peek().type)
  }

  // ----- entry points -----
  parseWhole(): Node {
    const node = this.parseExpression()
    if (this.peek().type !== 'eof') fail() // leftovers such as an extra )
    return node
  }

  // The heart of the right-to-left rule: take one term, then decide what the rest means.
  private parseExpression(): Node {
    const first = this.parseTerm()
    if (first.kind === 'name' && isAt(this.peek(), 'colon') && !this.atDoubleColon()) {
      this.next()
      return { kind: 'assign', name: first.name, value: this.parseExpression() }
    }
    if (first.kind === 'name' && this.atDoubleColon() && this.touchesPreviousToken()) {
      throw new QError('nyi') // a::5 is q's global assignment, outside the subset
    }
    if (this.atExpressionEnd()) return first // nothing follows: just the term itself
    if (first.kind === 'verb' || first.kind === 'adverb') {
      return { kind: 'monad', fn: first, arg: this.parseExpression() } // verb first: monadic
    }
    if (this.nextIsInfixVerb()) {
      const fn = this.parseVerbTerm()
      return { kind: 'dyad', fn, left: first, right: this.parseExpression() }
    }
    // Two nouns side by side: apply the left to the right (indexing or function call).
    return { kind: 'apply', fn: first, args: [this.parseExpression()] }
  }

  // Whether the next two tokens are touching colons, which together are :: rather than an assignment.
  private atDoubleColon(): boolean {
    const [first, second] = [this.tokens[this.pos], this.tokens[this.pos + 1]]
    return isAt(first, 'colon') && second !== undefined && isAt(second, 'colon') && second.start === first.end
  }

  // Whether the next token touches the one before it, as in `a::5` (but not in `count ::`).
  private touchesPreviousToken(): boolean {
    return this.pos > 0 && this.tokens[this.pos - 1].end === this.tokens[this.pos].start
  }

  private nextIsInfixVerb(): boolean {
    const token = this.peek()
    return token.type === 'verb' || (token.type === 'name' && INFIX_KEYWORDS.includes(token.text))
  }

  // A verb (or infix keyword) with any adverbs that follow it: `+/`.
  private parseVerbTerm(): Node {
    const token = this.next()
    let node: Node = token.type === 'verb' ? { kind: 'verb', op: token.text } : { kind: 'name', name: token.text }
    while (this.peek().type === 'adverb') {
      node = { kind: 'adverb', adverb: this.next().text as '/' | '\\', verb: node }
    }
    return node
  }

  // A primary followed by any number of [args] or adverbs.
  private parseTerm(): Node {
    let node = this.parsePrimary()
    for (;;) {
      if (isAt(this.peek(), 'open', '[')) {
        node = { kind: 'apply', fn: node, args: this.parseBracketArgs() }
      } else if (this.peek().type === 'adverb') {
        node = { kind: 'adverb', adverb: this.next().text as '/' | '\\', verb: node }
      } else {
        return node
      }
    }
  }

  // f[a;b;c] — an empty slot (f[1;]) becomes null and later makes a projection.
  private parseBracketArgs(): (Node | null)[] {
    this.next() // the [
    const args: (Node | null)[] = []
    if (isAt(this.peek(), 'close', ']')) {
      this.next()
      return args
    }
    for (;;) {
      const empty = this.peek().type === 'semi' || isAt(this.peek(), 'close', ']')
      args.push(empty ? null : this.parseExpression())
      if (this.peek().type !== 'semi') break
      this.next()
    }
    this.expectClose(']')
    return args
  }

  private parsePrimary(): Node {
    const token = this.peek()
    switch (token.type) {
      case 'literal':
        this.next()
        return { kind: 'literal', value: token.value! } // literals always carry a value
      case 'verb':
        this.next()
        return { kind: 'verb', op: token.text }
      case 'colon':
        return this.parseGenericNull()
      case 'name':
        if (QSQL_KEYWORDS.includes(token.text)) return this.parseQsql()
        this.next()
        return { kind: 'name', name: token.text }
      case 'open':
        if (token.text === '(') return this.parseParenthesized()
        if (token.text === '{') return this.parseLambda()
        return fail()
      default:
        return fail()
    }
  }

  // `::` is two colon tokens touching each other; together they are the generic null.
  private parseGenericNull(): Node {
    const first = this.next() // the first :
    const second = this.next()
    if (!isAt(second, 'colon') || second.start !== first.end) fail() // a lone : is not a value
    return { kind: 'literal', value: nil }
  }

  // ( ... ) is a grouped expression, a list (a;b;c), the empty list, or a table literal.
  private parseParenthesized(): Node {
    this.next() // the (
    if (isAt(this.peek(), 'open', '[')) return this.parseTableLiteral()
    if (isAt(this.peek(), 'close', ')')) {
      this.next()
      return { kind: 'literal', value: list([]) }
    }
    const items: Node[] = []
    for (;;) {
      items.push(this.parseExpression())
      if (this.peek().type !== 'semi') break
      this.next()
    }
    this.expectClose(')')
    return items.length === 1 ? items[0] : { kind: 'list', items }
  }

  // ([k:..] v:..) — columns before the ] are the key, those after are values.
  private parseTableLiteral(): Node {
    this.next() // the [
    const keys = this.parseColumnDefs(']')
    const cols = this.parseColumnDefs(')')
    return { kind: 'tableLiteral', keys, cols }
  }

  // name:expr definitions separated by ; and ended by the given closing bracket.
  private parseColumnDefs(closer: string): ColumnSpec[] {
    const defs: ColumnSpec[] = []
    if (isAt(this.peek(), 'close', closer)) {
      this.next()
      return defs
    }
    for (;;) {
      const nameToken = this.next()
      if (nameToken.type !== 'name' || !isAt(this.next(), 'colon')) fail()
      defs.push({ name: nameToken.text, expr: this.parseExpression() })
      if (this.peek().type !== 'semi') break
      this.next()
    }
    this.expectClose(closer)
    return defs
  }

  // {x+y} or {[a;b] a*b}
  private parseLambda(): Node {
    const open = this.next() // the {
    const firstBodyToken = this.pos
    const explicit = isAt(this.peek(), 'open', '[') ? this.parseParamList() : null
    const body: Node[] = []
    for (;;) {
      while (this.peek().type === 'semi') this.next()
      if (isAt(this.peek(), 'close', '}')) break
      body.push(this.parseExpression())
      if (this.peek().type !== 'semi' && !isAt(this.peek(), 'close', '}')) fail()
    }
    if (body.length === 0) fail() // an empty lambda is outside the subset
    const close = this.next() // the }
    const params = explicit ?? this.implicitParams(firstBodyToken, this.pos - 1)
    return { kind: 'lambda', params, body, source: this.source.slice(open.start, close.end) }
  }

  // [a;b;c] directly after the {.
  private parseParamList(): string[] {
    this.next() // the [
    const names: string[] = []
    for (;;) {
      const token = this.next()
      if (token.type !== 'name') fail()
      names.push(token.text)
      if (this.peek().type !== 'semi') break
      this.next()
    }
    this.expectClose(']')
    return names
  }

  // Parameters implied by which of x, y, z the body uses (ignoring nested lambdas).
  private implicitParams(from: number, to: number): string[] {
    let depth = 0
    let highest = 1 // a lambda always takes at least x
    for (const token of this.tokens.slice(from, to)) {
      if (isAt(token, 'open', '{')) depth++
      else if (isAt(token, 'close', '}')) depth--
      else if (depth === 0 && token.type === 'name' && IMPLICIT_PARAMS.includes(token.text)) {
        highest = Math.max(highest, IMPLICIT_PARAMS.indexOf(token.text) + 1)
      }
    }
    return IMPLICIT_PARAMS.slice(0, highest)
  }

  // ----- q-SQL -----

  // select/update/exec [columns] [by groups] from table [where conditions]
  private parseQsql(): Node {
    const op = this.next().text as 'select' | 'update' | 'exec'
    const clauseEnd = this.findClauseEnd()
    const clause = this.tokens.slice(this.pos, clauseEnd)
    this.pos = clauseEnd

    const [beforeFrom, afterFrom] = splitAtKeyword(clause, 'from', true)
    const [columnTokens, byTokens] = splitAtKeyword(beforeFrom, 'by')
    const [tableTokens, whereTokens] = splitAtKeyword(afterFrom, 'where')
    if (tableTokens.length === 0) fail()

    return {
      kind: 'qsql',
      op,
      columns: this.parseColumnSpecs(columnTokens),
      by: this.parseColumnSpecs(byTokens),
      table: this.parseSubExpression(tableTokens),
      where: splitOnCommas(whereTokens).map((tokens) => this.parseSubExpression(tokens)),
    }
  }

  // Index of the token that ends the q-SQL expression (a separator or unmatched closer).
  private findClauseEnd(): number {
    let depth = 0
    for (let i = this.pos; i < this.tokens.length; i++) {
      const token = this.tokens[i]
      if (token.type === 'open') depth++
      if (token.type === 'close') {
        if (depth === 0) return i
        depth--
      }
      if (depth === 0 && ['semi', 'newline', 'eof'].includes(token.type)) return i
    }
    return this.tokens.length - 1
  }

  private parseColumnSpecs(tokens: Token[]): ColumnSpec[] {
    return splitOnCommas(tokens).map((segment) => {
      const named = segment.length >= 2 && segment[0].type === 'name' && segment[1].type === 'colon'
      return named
        ? { name: segment[0].text, expr: this.parseSubExpression(segment.slice(2)) }
        : { expr: this.parseSubExpression(segment) }
    })
  }

  // Parse a slice of tokens as one complete expression.
  private parseSubExpression(tokens: Token[]): Node {
    if (tokens.length === 0) fail()
    return new Parser(tokens, this.source).parseWhole()
  }
}

// ---------- token-list helpers for q-SQL ----------

// Find a keyword name at bracket depth 0 and split the tokens around it.
// Returns [before, after]; when absent, `before` is everything and `after` is empty.
function splitAtKeyword(tokens: Token[], keyword: string, required = false): [Token[], Token[]] {
  let depth = 0
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'open') depth++
    if (tokens[i].type === 'close') depth--
    if (depth === 0 && isAt(tokens[i], 'name', keyword)) return [tokens.slice(0, i), tokens.slice(i + 1)]
  }
  return required ? fail() : [tokens, []]
}

// Split at top-level commas: in q-SQL clauses they separate items instead of joining lists.
function splitOnCommas(tokens: Token[]): Token[][] {
  if (tokens.length === 0) return []
  const segments: Token[][] = [[]]
  let depth = 0
  for (const token of tokens) {
    if (token.type === 'open') depth++
    if (token.type === 'close') depth--
    if (depth === 0 && isAt(token, 'verb', ',')) segments.push([])
    else segments[segments.length - 1].push(token)
  }
  return segments
}
