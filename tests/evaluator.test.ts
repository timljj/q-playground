import { describe, it, expect } from 'vitest'
import { q } from './helpers'
import { createSession, runScript } from '../src/q'

// Each describe block lists [input, expected console text] pairs.
const check = (cases: [string, string][]): void => {
  it.each(cases)('%s', (input, expected) => {
    expect(q(input)).toBe(expected)
  })
}

describe('arithmetic', () => {
  check([
    ['1+2', '3'],
    ['7-2', '5'],
    ['3--1', '4'],
    ['1 2 3+10', '11 12 13'],
    ['10+1 2 3', '11 12 13'],
    ['1 2 3*1 2 3', '1 4 9'],
    ['1+2.5', '3.5'],
    ['5%2', '2.5'],
    ['4%2', '2f'],
    ['1b+1b', '2'],
    ['101b+1', '2 1 2'],
    ['neg 3', '-3'],
    ['neg 1 2', '-1 -2'],
    ['(til 0)+1', '`long$()'],
    ['0N+1', '0N'],
    ['x:5;x-1', '4'],
  ])
  check([
    ['1 2+1 2 3', "'length"],
    ['`a+1', "'type"],
    ['"a"+1', "'type"],
    ['1+`a', "'type"],
    ['`a%2', "'type"],
  ])
})

describe('dates and times in arithmetic', () => {
  check([
    ['2024.01.15+1', '2024.01.16'],
    ['1+2024.01.15', '2024.01.16'],
    ['2024.01.16-1', '2024.01.15'],
    ['2024.01.16-2024.01.15', '1'],
    ['2024.01.15+2024.01.15', "'type"],
    ['2024.01.15*2', "'type"],
  ])
})

describe('comparison and match', () => {
  check([
    ['3>2', '1b'],
    ['1 2 3<2', '100b'],
    ['3<=3', '1b'],
    ['3>=4', '0b'],
    ['1<>2', '1b'],
    ['`a=`a', '1b'],
    ['"a"="a"', '1b'],
    ['1 2 3=1 5 3', '101b'],
    ['1 2=1 2 3', "'length"],
    ['`a=1', "'type"],
    ['1 2~1 2', '1b'],
    ['1~1f', '0b'],
    ['2024.01.16>2024.01.15', '1b'],
  ])
})

describe('lists and indexing', () => {
  check([
    ['til 5', '0 1 2 3 4'],
    ['til 1', ',0'],
    ['til 0', '`long$()'],
    ['til -1', "'domain"],
    ['til `a', "'type"],
    ['til 2.5', "'type"],
    ['count 1 2 3', '3'],
    ['count til 0', '0'],
    ['count 5', '1'],
    ['first 1 2 3', '1'],
    ['last 1 2 3', '3'],
    ['first til 0', '0N'],
    ['enlist 5', ',5'],
    ['enlist `a', ',`a'],
    ['(1;2;3)', '1 2 3'],
    ['()', '()'],
    ['raze (1 2;3 4)', '1 2 3 4'],
    ['raze (1;2)', '1 2'],
    ['where 101b', '0 2'],
    ['where 000b', '`long$()'],
    ['where 1 2 3f', "'type"],
    ['where -1 2', "'domain"],
    ['where 0N 1', "'domain"],
    ['1 2 3,4 5', '1 2 3 4 5'],
    ['1,2', '1 2'],
    ['1 2,`a', '1\n2\n`a'],
    ['2#1 2 3', '1 2'],
    ['5#1 2', '1 2 1 2 1'],
    ['-2#1 2 3', '2 3'],
    ['0#1 2 3', '`long$()'],
    ['3#7', '7 7 7'],
    ['x:10 20 30;x 0', '10'],
    ['x:10 20 30;x 0 2', '10 30'],
    ['x:10 20 30;x[1]', '20'],
    ['x:10 20 30;x 5', '0N'],
    ['x:10 20 30;x -1', '0N'],
    ['(1;`a;"b") 1', '`a'],
    ['x:10 20 30;x 1.5', "'type"],
    ['3 in 1 2 3', '1b'],
    ['1 5 in 1 2 3', '10b'],
    ['`a in `a`b', '1b'],
    ['5 xbar 3 7 12', '0 5 10'],
    ['count each (1 2;3)', '2 1'],
    ['{x*2} each 1 2 3', '2 4 6'],
  ])
})

describe('aggregates', () => {
  check([
    ['sum 1 2 3', '6'],
    ['sum 1.5 2', '3.5'],
    ['sum til 0', '0'],
    ['sum 5', '5'],
    ['sum `a`b', "'type"],
    ['avg 1 2 3 4', '2.5'],
    ['avg 1 2 3', '2f'],
    ['avg til 0', '0n'],
    ['min 3 1 2', '1'],
    ['max 3 1 2', '3'],
    ['max 1 5 2.5', '5f'],
    ['min til 0', '0N'],
    ['max 2024.01.15 2024.01.17', '2024.01.17'],
    ['sum 0N 1 2', '3'],
  ])
})

describe('adverbs', () => {
  check([
    ['+/1 2 3', '6'],
    ['*/1 2 3 4', '24'],
    ['+\\1 2 3', '1 3 6'],
    ['10+/1 2 3', '16'],
    ['10+\\1 2 3', '11 13 16'],
    ['{x+y}/1 2 3', '6'],
    ['{x+y}\\1 2 3', '1 3 6'],
    ['{x+y}/[10;1 2 3]', '16'],
    ['+/[10;1 2 3]', '16'],
    [',/(1 2;3)', '1 2 3'],
    ['+/til 0', '0'],
    ['+/5', '5'],
    ['(+/)1 2 3', '6'],
    ['{x+1}/5', "'nyi"],
    ['neg/5', "'nyi"],
  ])
})

describe('lambdas and projections', () => {
  check([
    ['{x+y}[1;2]', '3'],
    ['{x*2} 5', '10'],
    ['{[a;b] a*b}[3;4]', '12'],
    ['{x+y}[1;]', '{x+y}[1;]'],
    ['g:{x+y}[1;];g 5', '6'],
    ['g:{[a;b;c] a+b+c}[1;;3];g 5', '9'],
    ['{x+1}', '{x+1}'],
    ['{a:x+1; a*2} 3', '8'],
    ['n:10;{x+n} 5', '15'],
    ['f:{x+y};f[1;2]', '3'],
    ['{x}[1;2]', "'rank"],
    ['{x+y}[1;2;3]', "'rank"],
    ['{a:1;a}[0];a', "'a"],
  ])
})

describe('errors', () => {
  check([
    ['foo', "'foo"],
    ['1+foo', "'foo"],
    ['til[1;2]', "'rank"],
    ['neg[1;2]', "'rank"],
    ['(1+2', "'parse"],
    ['1+2)', "'parse"],
    ['1&2', "'nyi"],
    ['*5', "'nyi"],
    ['“abc”', '"abc"'],
    ['1+2 / a comment', '3'],
  ])
})

describe('runScript', () => {
  it('reports each statement with its source and line', () => {
    const results = runScript('1+1\n2*3', createSession())
    expect(results.map((r) => [r.source, r.line, r.kind])).toEqual([
      ['1+1', 1, 'value'],
      ['2*3', 2, 'value'],
    ])
    expect(results[1].value).toEqual({ tag: 'atom', type: 'long', value: 6 })
  })
  it('makes assignments and statements ending in ; silent', () => {
    const results = runScript('a:5\nb:6;\n1;2', createSession())
    expect(results.map((r) => r.kind)).toEqual(['silent', 'silent', 'silent', 'value'])
    expect(results[0].value).toBeUndefined()
  })
  it('keeps variables between runScript calls', () => {
    const session = createSession()
    runScript('a:5', session)
    expect(q('a+1', session)).toBe('6')
  })
  it('gives separate sessions separate variables', () => {
    runScript('a:5', createSession())
    expect(q('a', createSession())).toBe("'a")
  })
  it('stops at the first error and reports its line', () => {
    const results = runScript('1+1\n1+`a\n2', createSession())
    expect(results).toHaveLength(2)
    expect(results[1]).toMatchObject({ kind: 'error', error: "'type", line: 2, source: '1+`a' })
  })
  it('runs earlier statements before a later parse error', () => {
    const results = runScript('1+1\n(1+2', createSession())
    expect(results.map((r) => r.kind)).toEqual(['value', 'error'])
    expect(results[1].error).toBe("'parse")
  })
  it('reports the first line of a continued statement', () => {
    const results = runScript('x:1\ny:1+\n 2\ny', createSession())
    expect(results.map((r) => r.line)).toEqual([1, 2, 4])
  })
  it('returns nothing for empty or comment-only scripts', () => {
    expect(runScript('', createSession())).toEqual([])
    expect(runScript('/ nothing\n\n', createSession())).toEqual([])
  })
})

describe('smart punctuation from the iPad keyboard', () => {
  it('evaluates 3—1 (em dash) as a subtraction', () => {
    expect(q('3—1')).toBe('2')
  })
})

describe('the generic null ::', () => {
  it('displays as nothing', () => {
    expect(q('::')).toBe('')
  })
  it('reports a silent result, so the console shows only the echo', () => {
    expect(runScript('{x}[]', createSession())[0].kind).toBe('silent')
  })
  it('is what f[] passes to a one-parameter lambda', () => {
    expect(q('{count x}[]')).toBe('1')
    expect(q('{1+1}[]')).toBe('2')
    expect(q('{x+1}[]')).toBe("'type")
  })
  it('matches itself with ~', () => {
    expect(q('(::)~::')).toBe('1b')
    expect(q('(::)~1')).toBe('0b')
  })
  it('shows as :: inside a general list', () => {
    expect(q('(1;::)')).toBe('1\n::')
  })
  it("reports 'nyi when used as a function", () => {
    expect(q(':: 1')).toBe("'nyi")
    expect(q('::[1]')).toBe("'nyi")
  })
})

describe('unindented lines inside an open bracket (q needs the closing } indented)', () => {
  const failures = (src: string) => runScript(src, createSession()).filter((r) => r.kind === 'error')

  it("reports 'parse on the line of the unindented }", () => {
    const [error] = failures('f:{[a]\n  a+1\n}\nf 2')
    expect(error.error).toBe("'parse")
    expect(error.line).toBe(3)
  })
  it('reports an unindented line inside an open ( too', () => {
    expect(failures('a:(1;\n2)')[0].error).toBe("'parse")
  })
  it('still accepts an indented closing brace', () => {
    expect(q('f:{[a]\n  a+1\n  }\nf 2')).toBe('3')
  })
  it('still accepts a brace at the end of the last line', () => {
    expect(q('f:{[a]\n  a+1}\nf 2')).toBe('3')
  })
  it('still accepts a statement after the finished function', () => {
    expect(q('f:{[a]\n  b:a+1;\n  b*2\n  }\nf 2')).toBe('6')
  })
})

describe(':: round 3b gaps', () => {
  it("reports 'nyi for global assignment a::5 and {a::x}", () => {
    expect(q('a::5')).toBe("'nyi")
    expect(q('f:{a::x};f 1')).toBe("'nyi")
  })
  it('indexing with :: returns the whole thing', () => {
    expect(q('1 2 3[::]')).toBe('1 2 3')
    expect(q('d:`a`b!1 2;d[::]')).toBe('a| 1\nb| 2')
  })
  it('keeps :: + 1 a type error', () => {
    expect(q('::+1')).toBe("'type")
  })
  it('shows :: as :: in a table cell as well as a dict', () => {
    expect(q('`a`b!(::;1)')).toBe('a| ::\nb| 1')
  })
})
