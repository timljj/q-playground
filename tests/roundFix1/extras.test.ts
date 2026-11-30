// Fix round 1 extras: each over a table, # take on tables and the 'wsfull cap on cross.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('each over a table', () => {
  it('iterates the rows (as dictionaries)', () => {
    expect(q('count each ([] a:1 2; b:3 4)')).toBe('2 2')
  })
  it('passes each row dictionary to the function', () => {
    expect(q('{x`b} each ([] a:1 2; b:3 4)')).toBe('3 4')
  })
})

describe('# take on tables', () => {
  it('takes the first rows', () => {
    expect(q('(2#trade)~trade 0 1')).toBe('1b')
  })
  it('takes the last rows with a negative count', () => {
    expect(q('(-2#trade)~trade 18 19')).toBe('1b')
  })
  it('takes named columns', () => {
    expect(q('(`sym`price#trade)~([] sym:trade`sym; price:trade`price)')).toBe('1b')
  })
  it('takes one named column as a table', () => {
    expect(q('(enlist `size)#trade')).toBe(q('([] size:trade`size)'))
  })
  it('rejects an unknown column', () => {
    expect(q('`nope#trade')).toBe("'type")
  })
})

describe('cross on small inputs (the cap itself is tested in limitsSmall.test.ts)', () => {
  it('still works for small inputs', () => {
    expect(q('count 1 2 3 cross 4 5')).toBe('6')
  })
})
