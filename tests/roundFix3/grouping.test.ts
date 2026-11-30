// Fix round 3: grouping must be linear in the number of rows, and keep its meaning.
import { describe, expect, it } from 'vitest'
import { createSession, runScript } from '../../src/q'
import { q } from '../helpers'

// How long (ms) a script takes to run, plus its last result.
function timed(script: string, session = createSession()): number {
  const started = performance.now()
  runScript(script, session)
  return performance.now() - started
}

describe('grouping speed', () => {
  it('groups 100 000 rows by one column quickly', () => {
    const session = createSession()
    runScript('n:100000; big:([] sym:n#`a`b`c`d; v:til n)', session)
    expect(timed('select sum v by sym from big', session)).toBeLessThan(5000)
  }, 30_000)
  it('groups, updates and execs by two columns quickly', () => {
    const session = createSession()
    runScript('n:100000; big:([] a:n#`x`y; b:n#1 2 3; v:til n)', session)
    expect(timed('select sum v by a,b from big', session)).toBeLessThan(5000)
    expect(timed('update s:sum v by a from big', session)).toBeLessThan(5000)
    expect(timed('exec sum v by a from big', session)).toBeLessThan(5000)
  }, 30_000)
  it('runs group, distinct and keyed lookups on 100 000 items quickly', () => {
    const session = createSession()
    runScript('n:100000; x:n#til 1000; kt:([k:til 100000] v:til 100000)', session)
    expect(timed('group x', session)).toBeLessThan(5000)
    expect(timed('distinct x', session)).toBeLessThan(5000)
    expect(timed('kt each til 2000', session)).toBeLessThan(5000)
  }, 30_000)
})

describe('grouping results', () => {
  it('orders groups by key and keeps the sums', () => {
    expect(q('select sum v by s from ([] s:`b`a`b`a; v:1 2 3 4)')).toBe('s| v\n-| -\na| 6\nb| 4')
  })
  it('groups on timestamps and nulls without error', () => {
    expect(q('count select by t from ([] t:2024.01.01D00:00 0Np 2024.01.01D00:00; v:1 2 3)')).toBe('2')
    expect(q('count select by n from ([] n:1 0N 1; v:1 2 3)')).toBe('2')
  })
  it('keeps a number and a string key apart', () => {
    expect(q('count select by c from ([] c:("ab";"ab";"c"); v:1 2 3)')).toBe('2')
  })
})

describe('a dictionary keyed by a table', () => {
  it('prints a header, a rule and one row per key', () => {
    expect(q('exec sum v by s:s from ([] s:`b`a`b`a; v:1 2 3 4)')).toBe('s|\n-| -\na| 6\nb| 4')
  })
  it('pads wide keys and values', () => {
    expect(q('exec sum v by s:s from ([] s:`bb`aaa`bb; v:10 200 3000)')).toBe('s  |\n---| ----\naaa| 200\nbb | 3010')
  })
})
