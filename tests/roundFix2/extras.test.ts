// Fix round 2 extras, written before the code: tolerant float comparison, char vs number comparison,
// `where 0b`, the display of a float vector with a null, keyed tables staying keyed, and the error text
// for JavaScript RangeErrors.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { errorText } from '../../src/q/errorText'
import { QError } from '../../src/q/errors'

// https://code.kx.com/q/basics/precision/ : comparison tolerance is 2^-43 relative to the larger magnitude.
describe('tolerant float comparison', () => {
  it('treats numbers 1e-13 apart as equal', () => {
    expect(q('(1+1e-13)=1')).toBe('1b')
  })
  it('does not treat them as less or greater', () => {
    expect(q('1<1+1e-13')).toBe('0b')
    expect(q('(1+1e-13)>1')).toBe('0b')
  })
  it('keeps <= and >= true for tolerantly equal numbers', () => {
    expect(q('(1+1e-13)<=1')).toBe('1b')
    expect(q('(1+1e-13)>=1')).toBe('1b')
  })
  it('still tells apart numbers that differ by more than the tolerance', () => {
    expect(q('(1+1e-9)=1')).toBe('0b')
    expect(q('1<1+1e-9')).toBe('1b')
  })
  it('only treats zero as equal to zero', () => {
    expect(q('0f=1e-300')).toBe('0b')
  })
  it('applies to match', () => {
    expect(q('(1+1e-13)~1f')).toBe('1b')
  })
  it('applies to differ', () => {
    expect(q('differ 1 1.0000000000001')).toBe('10b')
  })
  it('applies to within', () => {
    expect(q('(1-1e-13) within 1 2')).toBe('1b')
  })
  it('leaves exact comparisons of in and distinct alone', () => {
    expect(q('count distinct 1 1.0000000000001')).toBe('2')
  })
})

// https://code.kx.com/q/basics/comparison/ : "characters are treated as their numeric value".
describe('char against number', () => {
  it('compares with <', () => {
    expect(q('"a"<98')).toBe('1b')
  })
  it('compares with =', () => {
    expect(q('"a"=97')).toBe('1b')
  })
  it('doc example', () => {
    expect(q('"0"<("4";"f";"F";4)')).toBe('1110b')
  })
  it('still compares two chars', () => {
    expect(q('"a"<"b"')).toBe('1b')
  })
  it('still rejects a symbol against a number', () => {
    expect(q('`a<1')).toBe("'type")
  })
})

describe('select with where 0b', () => {
  it('gives an empty table with the same columns', () => {
    expect(q('count select from trade where 0b')).toBe('0')
    expect(q('cols select from trade where 0b')).toBe(q('cols trade'))
  })
})

describe('float vector with a null', () => {
  it('shows 1 2 0n without an f suffix', () => {
    expect(q('1 2 0n')).toBe('1 2 0n')
  })
  it('shows whole floats with the f suffix', () => {
    expect(q('1 2f')).toBe('1 2f')
  })
  it('shows a null among fractions plainly', () => {
    expect(q('1.5 0n')).toBe('1.5 0n')
  })
})

// Unconfirmed against real q: keyed tables stay keyed.
describe('keyed tables stay keyed', () => {
  const kt = 'kt:([k:1 2] v:10 20)\n'
  it('after update', () => {
    expect(q(kt + 'type update w:v*2 from kt')).toBe('99h')
  })
  it('after delete with where', () => {
    expect(q(kt + 'type delete from kt where k=1')).toBe('99h')
    expect(q(kt + 'count delete from kt where k=1')).toBe('1')
  })
  it('after delete of a column', () => {
    expect(q('kt:([k:1 2] v:10 20; w:1 2)\ntype delete v from kt')).toBe('99h')
  })
  it('after select', () => {
    expect(q(kt + 'type select from kt where k=2')).toBe('99h')
  })
  it('keeps the values after update', () => {
    expect(q(kt + '(value update v:v+1 from kt)~([] v:11 21)')).toBe('1b')
  })
  it('select with by is still keyed by the group columns', () => {
    expect(q(kt + 'keys select sum v by k from kt')).toBe(',`k')
  })
})

describe('errorText', () => {
  it('maps a real stack overflow (V8 wording) to stack', () => {
    expect(errorText(new RangeError('Maximum call stack size exceeded'))).toBe("'stack")
  })
  it('maps the Firefox wording to stack', () => {
    const firefox = Object.assign(new Error('too much recursion'), { name: 'InternalError' })
    expect(errorText(firefox)).toBe("'stack")
  })
  it('maps any other RangeError to limit', () => {
    expect(errorText(new RangeError('Invalid array length'))).toBe("'limit")
  })
  it('shows a QError with its detail', () => {
    expect(errorText(new QError('nyi', 'why'))).toBe("'nyi (why)")
  })
  it('rethrows genuine bugs', () => {
    expect(() => errorText(new TypeError('bug'))).toThrow('bug')
  })
  it('reports runaway recursion as stack end to end', () => {
    expect(q('f:{f x}\nf 1')).toBe("'stack")
  })
})
