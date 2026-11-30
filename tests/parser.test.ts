import { describe, it, expect } from 'vitest'
import { parseExpression, parseProgram } from '../src/q/parser'
import { QError } from '../src/q/errors'
import { format } from '../src/q/format'
import type { Node } from '../src/q/ast'

// Render an AST as a Lisp-style string so tests can compare tree shapes easily.
// Dyads print as (verb left right), monads as (verb arg), applications as (@ fn args...).
function show(node: Node | null): string {
  if (node === null) return '_' // a skipped argument such as f[1;]
  switch (node.kind) {
    case 'literal':
      return format(node.value)
    case 'name':
      return node.name
    case 'verb':
      return node.op
    case 'adverb':
      return `${show(node.verb)}${node.adverb}`
    case 'monad':
      return `(${show(node.fn)} ${show(node.arg)})`
    case 'dyad':
      return `(${show(node.fn)} ${show(node.left)} ${show(node.right)})`
    case 'apply':
      return `(@ ${show(node.fn)} ${node.args.map(show).join(' ')})`
    case 'assign':
      return `(: ${node.name} ${show(node.value)})`
    case 'list':
      return `(list ${node.items.map(show).join(' ')})`
    case 'lambda':
      return `lambda[${node.params.join(',')}]{${node.body.map(show).join(';')}}`
    default:
      return node.kind
  }
}
const sx = (src: string): string => show(parseExpression(src))

const parseError = (src: string): string | undefined => {
  try {
    parseExpression(src)
    return undefined
  } catch (e) {
    return e instanceof QError ? e.code : 'other'
  }
}

describe('parser: right-to-left evaluation order', () => {
  it('gives a dyad the whole expression on its right', () => {
    expect(sx('2*3+4')).toBe('(* 2 (+ 3 4))')
    expect(sx('10-2-3')).toBe('(- 10 (- 2 3))')
  })
  it('lets parentheses override', () => {
    expect(sx('(2*3)+4')).toBe('(+ (* 2 3) 4)')
  })
  it('treats a verb at the start as monadic', () => {
    expect(sx('-x')).toBe('(- x)')
    expect(sx('-x+1')).toBe('(- (+ x 1))')
  })
  it('treats a verb after another verb as monadic', () => {
    expect(sx('1+-x')).toBe('(+ 1 (- x))')
  })
  it('treats a verb right after ( as monadic', () => {
    expect(sx('(-x)*2')).toBe('(* (- x) 2)')
  })
  it('parses a lone verb as a value', () => {
    expect(sx('(+)')).toBe('+')
  })
})

describe('parser: application and indexing', () => {
  it('treats noun noun as application', () => {
    expect(sx('count x')).toBe('(@ count x)')
    expect(sx('x 0')).toBe('(@ x 0)')
    expect(sx('sum x*2')).toBe('(@ sum (* x 2))')
  })
  it('parses bracket application with several arguments', () => {
    expect(sx('f[1;2]')).toBe('(@ f 1 2)')
    expect(sx('til[1;2]')).toBe('(@ til 1 2)')
  })
  it('keeps skipped bracket arguments as holes', () => {
    expect(sx('f[1;]')).toBe('(@ f 1 _)')
  })
  it('indexes dicts and tables by symbol', () => {
    expect(sx('d`a')).toBe('(@ d `a)')
    expect(sx('t`col')).toBe('(@ t `col)')
  })
  it('chains application right to left', () => {
    expect(sx('count first x')).toBe('(@ count (@ first x))')
  })
})

describe('parser: adverbs', () => {
  it('parses monadic over and scan', () => {
    expect(sx('+/1 2 3')).toBe('(+/ 1 2 3)')
    expect(sx('+\\1 2 3')).toBe('(+\\ 1 2 3)')
  })
  it('parses seeded over as a dyad with a derived verb', () => {
    expect(sx('10+/1 2 3')).toBe('(+/ 10 1 2 3)')
  })
  it('attaches adverbs to lambdas', () => {
    const node = parseExpression('{x+y}/ 1 2 3')
    expect(node.kind).toBe('monad')
    expect((node as { fn: Node }).fn.kind).toBe('adverb')
  })
})

describe('parser: assignment, lists, infix keywords', () => {
  it('parses assignment with the right side as a full expression', () => {
    expect(sx('a:5')).toBe('(: a 5)')
    expect(sx('a:b+1')).toBe('(: a (+ b 1))')
  })
  it('parses parenthesized lists', () => {
    expect(sx('(1;`a;"b")')).toBe('(list 1 `a "b")')
  })
  it('parses the empty list', () => {
    expect(sx('()')).toBe('()')
  })
  it('treats in, xbar and each as infix', () => {
    expect(sx('3 in 1 2 3')).toBe('(in 3 1 2 3)')
    expect(sx('5 xbar x')).toBe('(xbar 5 x)')
    expect(sx('count each x')).toBe('(each count x)')
  })
})

describe('parser: lambdas', () => {
  it('infers implicit parameters from x, y, z usage', () => {
    expect(sx('{x+y}')).toBe('lambda[x,y]{(+ x y)}')
    expect(sx('{x}')).toBe('lambda[x]{x}')
    expect(sx('{z}')).toBe('lambda[x,y,z]{z}')
    expect(sx('{1}')).toBe('lambda[x]{1}')
  })
  it('reads explicit parameter lists', () => {
    expect(sx('{[a;b] a*b}')).toBe('lambda[a,b]{(* a b)}')
  })
  it('parses several statements in a body', () => {
    expect(sx('{a:x+1; a*2}')).toBe('lambda[x]{(: a (+ x 1));(* a 2)}')
  })
  it('keeps the source text of a lambda', () => {
    const node = parseExpression('{x+y}') as { source: string }
    expect(node.source).toBe('{x+y}')
  })
  it('ignores x inside a nested lambda when counting parameters', () => {
    expect(sx('{y+{x}[1]}')).toBe('lambda[x,y]{(+ y (@ lambda[x]{x} 1))}')
  })
})

describe('parser: tables and q-SQL', () => {
  it('parses an unkeyed table literal', () => {
    const node = parseExpression('([] a:1 2; b:`x`y)') as Extract<Node, { kind: 'tableLiteral' }>
    expect(node.kind).toBe('tableLiteral')
    expect(node.keys).toEqual([])
    expect(node.cols.map((c) => c.name)).toEqual(['a', 'b'])
  })
  it('parses a keyed table literal', () => {
    const node = parseExpression('([k:1 2] v:3 4)') as Extract<Node, { kind: 'tableLiteral' }>
    expect(node.keys.map((c) => c.name)).toEqual(['k'])
    expect(node.cols.map((c) => c.name)).toEqual(['v'])
  })
  const sql = (src: string): Extract<Node, { kind: 'qsql' }> =>
    parseExpression(src) as Extract<Node, { kind: 'qsql' }>

  it('parses select with no clauses', () => {
    const n = sql('select from t')
    expect(n.op).toBe('select')
    expect(n.columns).toEqual([])
    expect(n.by).toEqual([])
    expect(n.where).toEqual([])
    expect(show(n.table)).toBe('t')
  })
  it('treats commas in column and where lists as separators', () => {
    const n = sql('select a,b from t where x>1, y<2')
    expect(n.columns.map((c) => show(c.expr))).toEqual(['a', 'b'])
    expect(n.where.map(show)).toEqual(['(> x 1)', '(< y 2)'])
  })
  it('parses named columns and by', () => {
    const n = sql('select mx:max price by sym from trade where size>100')
    expect(n.columns[0].name).toBe('mx')
    expect(show(n.columns[0].expr)).toBe('(@ max price)')
    expect(n.by.map((c) => show(c.expr))).toEqual(['sym'])
  })
  it('parses exec and update', () => {
    expect(sql('exec a,b from t').op).toBe('exec')
    const u = sql('update m:(bid+ask)%2 from quote where bid>1')
    expect(u.op).toBe('update')
    expect(u.columns[0].name).toBe('m')
    expect(u.where).toHaveLength(1)
  })
  it('stops a q-SQL expression at a closing bracket', () => {
    expect(show(parseExpression('count (select from t)'))).toBe('(@ count qsql)')
  })
  it('requires from', () => {
    expect(parseError('select a')).toBe('parse')
  })
})

describe('parser: errors', () => {
  it('reports unbalanced brackets as parse errors', () => {
    expect(parseError('(1+2')).toBe('parse')
    expect(parseError('1+2)')).toBe('parse')
    expect(parseError('f[1;2')).toBe('parse')
    expect(parseError('{x+1')).toBe('parse')
  })
  it('reports a dangling verb inside an open bracket as a parse error', () => {
    // a verb with nothing on its right is a projection in q (1+ waits for its right argument), so only unclosed brackets fail
    expect(parseError('(1+')).toBe('parse')
  })
  it('reports bad tokens as parse errors', () => {
    expect(parseError('1 § 2')).toBe('parse')
    expect(parseError('"abc')).toBe('parse')
  })
})

describe('parser: programs', () => {
  it('splits statements on newlines and semicolons with 1-based lines', () => {
    const p = parseProgram('a:1\nb:2;c:3')
    expect(p.map((s) => s.line)).toEqual([1, 2, 2])
    expect(p.map((s) => s.source)).toEqual(['a:1', 'b:2', 'c:3'])
  })
  it('marks statements ended by ; as silent', () => {
    const p = parseProgram('1;2')
    expect(p.map((s) => s.silent)).toEqual([true, false])
    expect(parseProgram('x+1;')[0].silent).toBe(true)
  })
  it('joins continuation lines into the previous statement', () => {
    const p = parseProgram('a:1+\n  2')
    expect(p).toHaveLength(1)
    expect(show(p[0].parse())).toBe('(: a (+ 1 2))')
  })
  it('skips blank lines and comment-only lines', () => {
    expect(parseProgram('\n/ hi\n  \n1\n')).toHaveLength(1)
  })
  it('parses each statement lazily so earlier statements are unaffected by a later error', () => {
    const p = parseProgram('1+1\n(1+2')
    expect(show(p[0].parse())).toBe('(+ 1 1)')
    expect(() => p[1].parse()).toThrow(QError)
  })
})
