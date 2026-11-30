import { expect, it } from 'vitest'
import { q } from '../helpers'

// Each case is [q source, expected console text].
export const check = (cases: [string, string][]): void => {
  it.each(cases)('%s', (input, expected) => {
    expect(q(input)).toBe(expected)
  })
}

// Each case is [expression, expected expression]; passes when q's ~ (match) says they are identical.
export const same = (cases: [string, string][]): void => {
  it.each(cases)('%s ~ %s', (input, expected) => {
    expect(q(`(${input})~(${expected})`)).toBe('1b')
  })
}
