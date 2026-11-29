import { describe, it, expect } from 'vitest'
import { q } from './helpers'

// Every row of the display table in the spec: [input, exact expected output].
const rows: [string, string][] = [
  ['2*3+4', '14'],
  ['(2*3)+4', '10'],
  ['10-2-3', '11'],
  ['3%1', '3f'],
  ['1 2 3%2', '0.5 1 1.5'],
  ['1 2 3=1 5 3', '101b'],
  ['+\\1 2 3', '1 3 6'],
  ['10+/1 2 3', '16'],
  ['enlist 5', ',5'],
  ['til 0', '`long$()'],
  ['`a`b!1 2', 'a| 1\nb| 2'],
  ['2024.01.15+1', '2024.01.16'],
  ['1 2+1 2 3', "'length"],
  ['`a+1', "'type"],
  ['til[1;2]', "'rank"],
  ['(1+2', "'parse"],
]

describe('display table from the spec', () => {
  it.each(rows)('%s', (input, expected) => {
    expect(q(input)).toBe(expected)
  })
})

describe('other display rules', () => {
  it('shows symbols, strings and chars', () => {
    expect(q('`a`b`c')).toBe('`a`b`c')
    expect(q('`a')).toBe('`a')
    expect(q('"abc"')).toBe('"abc"')
    expect(q('"a"')).toBe('"a"')
  })
  it('shows a mixed list one item per line', () => {
    expect(q('(1;`a;"b")')).toBe('1\n`a\n"b"')
  })
  it('shows float vectors with f only when all items are whole', () => {
    expect(q('1 2 3f')).toBe('1 2 3f')
    expect(q('1 2.5')).toBe('1 2.5')
  })
  it('shows booleans', () => {
    expect(q('1b')).toBe('1b')
  })
})
