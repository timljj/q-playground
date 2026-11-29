import { QError } from '../errors'
import { bool, type AtomValue, type BuiltinTable, type QAtom, type QType, type QValue } from '../values'
import { atomwise, isNumericType, type AtomOp } from './arithmetic'

// Which atoms may be compared with each other: numbers with numbers,
// chars with chars, symbols with symbols, and each temporal type with itself.
const category = (t: QType): string => (isNumericType(t) ? 'number' : t)

// Order two raw values; nulls (NaN) sort before everything and equal each other.
export function compareValues(x: AtomValue, y: AtomValue): number {
  if (x === y) return 0
  if (typeof x === 'number' && typeof y === 'number') {
    if (Number.isNaN(x)) return Number.isNaN(y) ? 0 : -1
    if (Number.isNaN(y)) return 1
  }
  return x < y ? -1 : 1
}

// True when two atoms are comparable and equal (used by `in` and dict lookup).
export function atomsEqual(a: QAtom, b: QAtom): boolean {
  return category(a.type) === category(b.type) && compareValues(a.value, b.value) === 0
}

// Build an atom operation from a test on the ordering result (-1, 0 or 1).
function comparison(test: (order: number) => boolean): AtomOp {
  return (a, b) => {
    if (category(a.type) !== category(b.type)) throw new QError('type')
    return bool(test(compareValues(a.value, b.value)))
  }
}

// Strict structural equality for the ~ (match) verb: same shape, same types, same values.
export function matches(x: QValue, y: QValue): boolean {
  if (x.tag !== y.tag) return false
  switch (x.tag) {
    case 'null':
      return true // :: matches ::
    case 'atom':
      return x.type === (y as QAtom).type && compareValues(x.value, (y as QAtom).value) === 0
    case 'vector': {
      const other = y as typeof x
      return x.type === other.type && x.items.length === other.items.length &&
        x.items.every((item, i) => compareValues(item, other.items[i]) === 0)
    }
    case 'list': {
      const other = y as typeof x
      return x.items.length === other.items.length && x.items.every((item, i) => matches(item, other.items[i]))
    }
    case 'dict': {
      const other = y as typeof x
      return matches(x.keys, other.keys) && matches(x.values, other.values)
    }
    case 'table': {
      const other = y as typeof x
      return x.names.join() === other.names.join() && x.cols.every((col, i) => matches(col, other.cols[i]))
    }
    case 'keyed': {
      const other = y as typeof x
      return matches(x.key, other.key) && matches(x.value, other.value)
    }
    default:
      return x === y // functions match only themselves
  }
}

const compareBuiltin = (test: (order: number) => boolean) => ({
  dyad: (x: QValue, y: QValue) => atomwise(x, y, comparison(test), 'boolean'),
})

export const compareBuiltins: BuiltinTable = {
  '=': compareBuiltin((o) => o === 0),
  '<>': compareBuiltin((o) => o !== 0),
  '<': compareBuiltin((o) => o < 0),
  '>': compareBuiltin((o) => o > 0),
  '<=': compareBuiltin((o) => o <= 0),
  '>=': compareBuiltin((o) => o >= 0),
  '~': { dyad: (x, y) => bool(matches(x, y)) },
}
