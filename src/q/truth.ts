import { QError } from './errors'
import type { QAtom, QValue } from './values'

// Whether a value counts as "true" in $[test;yes;no] and in while-style iteration.
// code.kx.com only says that a zero test selects the false branch, so we treat
// numeric zero (0, 0b, 0.0) as false, every other atom as true, and anything
// that is not a single value (a list, a dict ...) as a type error.
export function isTruthy(test: QValue): boolean {
  if (test.tag !== 'atom') throw new QError('type')
  return test.value !== 0
}

// Whether an atom is "zero" for `not`, `all` and `any`: the number 0 (also a date, time ... that is 0)
// or the char with code 0. A symbol has no zero, so it is a type error.
export function isZeroAtom(a: QAtom): boolean {
  if (a.type === 'symbol') throw new QError('type')
  if (a.type === 'char') return a.value === '\0'
  return Number(a.value) === 0 // Number() also turns the BigInt of a timestamp into a plain number
}
