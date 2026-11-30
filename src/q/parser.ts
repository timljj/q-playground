import { QError } from './errors'
import { normalizeSource, tokenize, type Token } from './lexer'
import type { ColumnSpec, Node, RowLimit } from './ast'
import { list, nil, type Adverb } from './values'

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

// Keywords that behave as infix verbs: `3 in x`, `5 xbar x`, `f each x`, `7 mod 3`.
const INFIX_KEYWORDS = [
  'in', 'xbar', 'each', 'peach', 'mod', 'div', 'like', 'within', 'except', 'inter', 'union',
  'cross', 'sublist', 'rotate', 'ss', 'xexp', 'xlog', 'cut', 'sv', 'vs', 'xkey',
]
const QSQL_KEYWORDS = ['select', 'update', 'exec', 'delete']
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
  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)]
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
    const node = this.peek().type === 'system' ? this.parseSystem() : this.parseExpression()
    if (this.peek().type !== 'eof') fail() // leftovers such as an extra )
    return node
  }

  // The heart of the right-to-left rule: take one term, then decide what the rest means.
  private parseExpression(): Node {
    const startsWithBracket = isAt(this.peek(), 'open', '(')
    const first = this.parseTerm()
    const assignment = this.parseAssignment(first)
    if (assignment) return assignment
    if (this.atExpressionEnd()) return first // nothing follows: just the term itself
    // A bare verb or adverb applies to what follows it (-x, +/x). In brackets, (+) is a value instead.
    if (!startsWithBracket && (first.kind === 'verb' || first.kind === 'adverb')) {
      return { kind: 'monad', fn: first, arg: this.parseExpression() } // verb first: monadic
    }
    if (this.nextIsInfixVerb(first)) {
      const fn = this.parseVerbTerm()
      // `(10>)`, `dbl:2*` and `f[105>;x]` have no right side: they are projections waiting for it.
      if (this.atExpressionEnd()) return { kind: 'apply', fn, args: [first, null] }
      return { kind: 'dyad', fn, left: first, right: this.parseExpression() }
    }
    // Two nouns side by side: apply the left to the right (indexing or function call).
    return { kind: 'apply', fn: first, args: [this.parseExpression()] }
  }

  // ----- assignment -----

  // Recognise  a:v   a::v   a+:v   a[i]:v   a[i]+:v  after the term `target`; undefined when it is none of them.
  private parseAssignment(target: Node): Node | undefined {
    if (target.kind === 'name') {
      return this.parseAssignTail((value, op, global) => ({ kind: 'assign', name: target.name, value, op, global }))
    }
    if (target.kind === 'apply' && target.fn.kind === 'name') {
      const name = target.fn.name
      return this.parseAssignTail((value, op) => ({ kind: 'assignIndex', name, index: target.args, value, op }), false)
    }
    return undefined
  }

  // Look at the tokens after the target. `build` makes the node once the right side is parsed.
  private parseAssignTail(
    build: (value: Node, op: Node | undefined, global: boolean) => Node,
    allowGlobal = true,
  ): Node | undefined {
    if (this.atDoubleColon() && allowGlobal && this.touchesPreviousToken()) {
      this.next()
      this.next() // both colons of ::
      return build(this.parseExpression(), undefined, true)
    }
    if (isAt(this.peek(), 'colon') && !this.atDoubleColon()) {
      this.next()
      return build(this.parseExpression(), undefined, false)
    }
    if (this.atCompoundOperator()) {
      const op: Node = { kind: 'verb', op: this.next().text }
      this.next() // the colon
      return build(this.parseExpression(), op, false)
    }
    return undefined
  }

  // Whether the next two tokens are a verb touching a colon, as in the + and : of `x+:1`.
  private atCompoundOperator(): boolean {
    const [verb, colon] = [this.peek(), this.peek(1)]
    return verb.type === 'verb' && colon.type === 'colon' && colon.start === verb.end
  }

  // Whether the next two tokens are touching colons, which together are :: rather than an assignment.
  private atDoubleColon(): boolean {
    const [first, second] = [this.peek(), this.peek(1)]
    return isAt(first, 'colon') && isAt(second, 'colon') && second.start === first.end
  }

  // Whether the next token touches the one before it, as in `a::5` (but not in `count ::`).
  private touchesPreviousToken(): boolean {
    return this.pos > 0 && this.tokens[this.pos - 1].end === this.tokens[this.pos].start
  }

  // ----- verbs used between two values -----

  // After a value: an operator, an infix keyword, a lambda (`10{x+y}/1 2`)
  // or a name with an adverb (`0 f/ 1 2`) is used infix. A lambda right after a bare name is
  // an argument instead (`type {x}`), because a name could be a function waiting for it.
  private nextIsInfixVerb(first: Node): boolean {
    const token = this.peek()
    if (token.type === 'verb') return true
    if (isAt(token, 'open', '{')) return first.kind !== 'name' || this.lambdaHasAdverb()
    if (token.type !== 'name') return false
    return INFIX_KEYWORDS.includes(token.text) || this.peek(1).type === 'adverb'
  }

  // Whether the lambda starting at the next token is followed by an adverb, as in `a{x+y}/1 2 3`.
  private lambdaHasAdverb(): boolean {
    let depth = 0
    for (let i = this.pos; i < this.tokens.length; i++) {
      const token = this.tokens[i]
      if (isAt(token, 'open', '{')) depth++
      if (isAt(token, 'close', '}') && --depth === 0) return this.tokens[i + 1]?.type === 'adverb'
    }
    return false
  }

  // A verb, infix keyword or lambda with any adverbs that follow it: `+/`.
  private parseVerbTerm(): Node {
    const token = this.peek()
    let node: Node
    if (isAt(token, 'open', '{')) {
      node = this.parseLambda()
    } else {
      this.next()
      node = token.type === 'verb' ? { kind: 'verb', op: token.text } : { kind: 'name', name: token.text }
    }
    return this.wrapInAdverbs(node)
  }

  private wrapInAdverbs(verb: Node): Node {
    let node = verb
    while (this.peek().type === 'adverb') {
      node = { kind: 'adverb', adverb: this.next().text as Adverb, verb: node }
    }
    return node
  }

  // A primary followed by any number of [args] or adverbs.
  private parseTerm(): Node {
    let node = this.parsePrimary()
    for (;;) {
      if (isAt(this.peek(), 'open', '[')) {
        node = this.buildBracketCall(node, this.parseBracketArgs())
      } else if (this.peek().type === 'adverb') {
        node = { kind: 'adverb', adverb: this.next().text as Adverb, verb: node }
      } else {
        return node
      }
    }
  }

  // $[a;b;c...] is the lazy cond; every other f[args] is an ordinary call.
  private buildBracketCall(fn: Node, args: (Node | null)[]): Node {
    const isCond = fn.kind === 'verb' && fn.op === '$' && args.length >= 3
    if (!isCond) return { kind: 'apply', fn, args }
    if (args.some((arg) => arg === null)) fail() // $[a;;c] has no meaning
    return { kind: 'cond', args: args as Node[] }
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
      args.push(empty ? null : this.atLoneColon() ? this.parseLoneColon() : this.parseExpression())
      if (this.peek().type !== 'semi') break
      this.next()
    }
    this.expectClose(']')
    return args
  }

  // A : alone between brackets or semicolons, as in @[x;i;:;y], is Assign used as a function.
  private atLoneColon(): boolean {
    return isAt(this.peek(), 'colon') && (this.peek(1).type === 'semi' || isAt(this.peek(1), 'close', ']'))
  }

  private parseLoneColon(): Node {
    this.next() // the :
    return { kind: 'verb', op: ':' }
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
        return nameOrField(token.text)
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
  // An empty slot such as the middle of (1;;3) is the generic null.
  private parseParenthesized(): Node {
    this.next() // the (
    if (isAt(this.peek(), 'open', '[')) return this.parseTableLiteral()
    if (isAt(this.peek(), 'close', ')')) {
      this.next()
      return { kind: 'literal', value: list([]) }
    }
    const items: Node[] = []
    for (;;) {
      const empty = this.peek().type === 'semi' || isAt(this.peek(), 'close', ')')
      items.push(empty ? { kind: 'literal', value: nil } : this.parseExpression())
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

  // {x+y} or {[a;b] a*b}; an empty body {} is allowed (it returns ::).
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
      else if (depth === 0 && token.type === 'name' && IMPLICIT_PARAMS.includes(baseName(token.text))) {
        highest = Math.max(highest, IMPLICIT_PARAMS.indexOf(baseName(token.text)) + 1)
      }
    }
    return IMPLICIT_PARAMS.slice(0, highest)
  }

  // ----- q-SQL -----

  // select/update/exec/delete [columns] [by groups] from table [where conditions]
  private parseQsql(): Node {
    const op = this.next().text as 'select' | 'update' | 'exec' | 'delete'
    const limit = op === 'select' && isAt(this.peek(), 'open', '[') ? this.parseLimit() : undefined
    const clauseEnd = this.findClauseEnd()
    const clause = this.tokens.slice(this.pos, clauseEnd)
    this.pos = clauseEnd

    const [beforeFrom, afterFrom] = splitAtKeyword(clause, 'from', true)
    const [columnTokens, byTokens] = splitAtKeyword(beforeFrom, 'by')
    const [tableTokens, whereTokens] = splitAtKeyword(afterFrom, 'where')
    const hasWhere = afterFrom.length > tableTokens.length // the word `where` itself was found
    if (tableTokens.length === 0 || (hasWhere && whereTokens.length === 0)) fail() // `where` needs a condition

    const columns = this.parseColumnSpecs(columnTokens)
    const by = this.parseColumnSpecs(byTokens)
    if (op === 'delete') checkDelete(columns, by, whereTokens.length > 0)
    return {
      kind: 'qsql',
      op,
      columns,
      by,
      table: this.parseSubExpression(tableTokens),
      where: splitOnCommas(whereTokens).map((tokens) => this.parseSubExpression(tokens)),
      limit,
    }
  }

  // select[n], select[n;<col], select[n;>col] or select[<col]: the bracket directly after the word select.
  private parseLimit(): RowLimit {
    const args = this.parseBracketArgs()
    if (args.length < 1 || args.length > 2 || args.some((arg) => arg === null)) fail()
    const [first, second] = args as Node[]
    // A lone argument is a row count, unless it is an order such as >price.
    if (second === undefined) return isOrder(first) ? { order: orderOf(first) } : { count: first }
    if (!isOrder(second)) return fail()
    return { count: first, order: orderOf(second) }
  }

  // ----- system commands -----

  // \t expr, \t:n expr, \ts expr, \v, \a, \l file ... The lexer made the \command one 'system' token;
  // the rest of the line is an expression only for the two timing commands.
  private parseSystem(): Node {
    const [, name, repeat] = /^\\(\\|\w+)(?::(\d+))?$/.exec(this.next().text) ?? fail()
    const timing = name === 't' || name === 'ts'
    const arg = timing && !this.atExpressionEnd() ? this.parseExpression() : undefined
    if (name === 'ts' && arg === undefined) fail() // \ts needs something to time
    if (!timing) this.pos = this.tokens.length - 1 // other commands ignore the rest of the line
    return { kind: 'system', name, repeat: repeat === undefined ? undefined : Number(repeat), arg }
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

// ---------- names with a date/time part ----------

// The variable part of a name token: `time` for both `time` and `time.minute`.
const baseName = (text: string): string => text.split('.')[0]

// A plain name, or for `time.minute` the field `minute` taken from the variable `time`.
function nameOrField(text: string): Node {
  const [name, field] = text.split('.')
  const variable: Node = { kind: 'name', name }
  return field === undefined ? variable : { kind: 'field', target: variable, field }
}

// ---------- token-list helpers for q-SQL ----------

type MonadNode = Extract<Node, { kind: 'monad' }>

// Whether a select[...] argument is an order such as <price or >price.
const isOrder = (node: Node): node is MonadNode =>
  node.kind === 'monad' && node.fn.kind === 'verb' && ['<', '>'].includes(node.fn.op)

// The sort order an order argument asks for: > is descending, < ascending.
const orderOf = (node: MonadNode): { descending: boolean; column: Node } => ({
  descending: node.fn.kind === 'verb' && node.fn.op === '>',
  column: node.arg,
})

// delete takes bare column names or a where clause, never both, and has no by clause.
function checkDelete(columns: ColumnSpec[], by: ColumnSpec[], hasWhere: boolean): void {
  const bareNames = columns.every((spec) => spec.name === undefined && spec.expr.kind === 'name')
  if (by.length > 0 || !bareNames || (columns.length > 0 && hasWhere)) fail()
}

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
