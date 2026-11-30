// Fix round 3: reshape and dictionary take/find. https://code.kx.com/q/ref/take/
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('reshape with a vector on the left', () => {
  it('cycles the items to fill a symbol matrix', () => {
    expect(q('(2 4#`Arthur`Steve`Dennis) 1')).toBe('`Steve`Dennis`Arthur`Steve')
  })
  it('makes three dimensions', () => {
    expect(q('count each 2 3 4#"a"')).toBe('3 3')
    expect(q('(2 2 3#til 5)~((0 1 2;3 4 0);(1 2 3;4 0 1))')).toBe('1b')
  })
  it('lets 0N make the second dimension maximal', () => {
    expect(q('0N 3#til 10')).toBe('0 1 2\n3 4 5\n6 7 8\n,9')
  })
  it('lets 0N in the second place split the rows', () => {
    expect(q('3 0N#til 10')).toBe('0 1 2\n3 4 5\n6 7 8 9')
    expect(q('4 0N#til 9')).toBe('0 1\n2 3\n4 5\n6 7 8')
  })
  it('treats a one-item vector as a plain take', () => {
    expect(q('enlist[2]#til 10')).toBe('0 1')
  })
  it('allows a zero dimension', () => {
    expect(q('(enlist("";""))~1 2 0#"a"')).toBe('1b')
  })
  it('gives domain for nulls in other places or a negative size', () => {
    expect(q('2 0N 3#til 5')).toBe("'domain")
    expect(q('2 3 0N#til 5')).toBe("'domain")
    expect(q('-1 2#til 5')).toBe("'domain")
  })
  it('reports wsfull for an oversized result before building it', () => {
    expect(q('100000 100000#1')).toBe("'wsfull")
  })
})

describe('take on a dictionary', () => {
  const d = 'd:`a`b`c!1 2 3;'
  it('takes leading entries', () => {
    expect(q(`${d} 2#d`)).toBe('a| 1\nb| 2')
  })
  it('takes entries for one key in a list', () => {
    expect(q(`${d} enlist[\`a]#d`)).toBe('a| 1')
  })
  it('gives a null for an unknown key', () => {
    expect(q(`${d} \`a\`z#d`)).toBe('a| 1\nz| 0N')
  })
})

describe('find on a dictionary', () => {
  const d = 'd:`a`b`c!10 20 30;'
  it('returns the key of the first match', () => {
    expect(q(`${d} d?20`)).toBe('`b')
  })
  it('returns a null key when nothing matches', () => {
    expect(q(`${d} d?99`)).toBe('`')
  })
  it('looks up each item of a list', () => {
    expect(q(`${d} d?10 30`)).toBe('`a`c')
  })
})
