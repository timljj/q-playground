import { QError } from '../errors'
import { bool, type AtomValue, type BuiltinTable, type QAtom, type QType, type QValue } from '../values'
import { isTemporalType } from '../types/info'
import { atomwise, isNumericType, type AtomOp } from './arithmetic'
import { castAtom } from './cast'

// Which atoms may be compared with each other: numbers (of any numeric type) with numbers,
// chars with chars, symbols with symbols, and each temporal type with itself.
// (Different temporal types, and chars with numbers, are handled by orderAtoms below.)
export const category = (t: QType): string => (isNumericType(t) ? 'number' : t)

// Floats are "equal" when they differ by at most this fraction of the larger one: 2^-43, fixed in q.
// See https://code.kx.com/q/basics/precision/
const TOLERANCE = 2 ** -43

// Order two raw values; nulls (NaN) sort before everything and equal each other.
export function compareValues(x: AtomValue, y: AtomValue): number {
  if (x === y) return 0
  if (typeof x === 'number' && typeof y === 'number') {
    if (Number.isNaN(x)) return Number.isNaN(y) ? 0 : -1
    if (Number.isNaN(y)) return 1
  }
  return x < y ? -1 : 1
}

// Like compareValues, but two floats that are within the comparison tolerance count as equal.
// Zero is only tolerantly equal to zero, and infinities are compared exactly.
export function compareTolerantly(x: number, y: number): number {
  const bothFinite = Number.isFinite(x) && Number.isFinite(y)
  if (bothFinite && Math.abs(x - y) <= TOLERANCE * Math.max(Math.abs(x), Math.abs(y))) return 0
  return compareValues(x, y)
}

// The type each pair of different temporal types is compared in: https://code.kx.com/q/basics/comparison/
// (the pair is listed once; the order of the two operands does not matter). Pairs not listed give 'type.
const COMPARISON_TYPES: [QType, QType, QType][] = [
  ['timestamp', 'month', 'timestamp'], ['timestamp', 'date', 'timestamp'], ['timestamp', 'timespan', 'timespan'],
  ['timestamp', 'minute', 'minute'], ['timestamp', 'second', 'second'], ['timestamp', 'time', 'time'],
  ['month', 'date', 'date'],
  ['timespan', 'minute', 'timespan'], ['timespan', 'second', 'timespan'], ['timespan', 'time', 'timespan'],
  ['minute', 'second', 'second'], ['minute', 'time', 'time'], ['second', 'time', 'time'],
]

const comparisonType = (a: QType, b: QType): QType | undefined =>
  COMPARISON_TYPES.find(([p, q]) => (p === a && q === b) || (p === b && q === a))?.[2]

// The numeric value of an atom for comparing: a char counts as its character code.
const comparable = (a: QAtom): AtomValue => (a.type === 'char' ? (a.value as string).charCodeAt(0) : a.value)

// Order two atoms (-1, 0 or 1), raising 'type when q cannot compare them.
// Same-category atoms compare directly; a char compares as its code against a number; two different
// temporal types are first both converted to the type the comparison matrix names.
export function orderAtoms(a: QAtom, b: QAtom): number {
  const hasFloat = a.type === 'float' || a.type === 'real' || b.type === 'float' || b.type === 'real'
  const order = (x: AtomValue, y: AtomValue): number =>
    hasFloat && typeof x === 'number' && typeof y === 'number' ? compareTolerantly(x, y) : compareValues(x, y)
  const charAndNumber = (a.type === 'char' && isNumericType(b.type)) || (b.type === 'char' && isNumericType(a.type))
  if (category(a.type) === category(b.type) || charAndNumber) return order(comparable(a), comparable(b))
  const type = isTemporalType(a.type) && isTemporalType(b.type) ? comparisonType(a.type, b.type) : undefined
  if (!type) throw new QError('type')
  return order(castAtom(type, a).value, castAtom(type, b).value)
}

// True when two atoms are comparable and equal (used by `in` and dict lookup).
export function atomsEqual(a: QAtom, b: QAtom): boolean {
  return category(a.type) === category(b.type) && compareValues(a.value, b.value) === 0
}

// Build an atom operation from a test on the ordering result (-1, 0 or 1).
function comparison(test: (order: number) => boolean): AtomOp {
  return (a, b) => {
    return bool(test(orderAtoms(a, b)))
  }
}

// Whether two raw values of one type are equal; with `tolerant`, floats and reals within the tolerance are equal.
function sameValues(type: QType, x: AtomValue, y: AtomValue, tolerant: boolean): boolean {
  const useTolerance = tolerant && (type === 'float' || type === 'real') && typeof x === 'number' && typeof y === 'number'
  return (useTolerance ? compareTolerantly(x, y) : compareValues(x, y)) === 0
}

// Structural equality: same shape, same types, same values. Exact by default (as distinct, in and group need);
// the ~ (match) verb and differ pass `tolerant` so floats within the comparison tolerance match.
export function matches(x: QValue, y: QValue, tolerant = false): boolean {
  if (x.tag !== y.tag) return false
  switch (x.tag) {
    case 'null':
      return true // :: matches ::
    case 'atom':
      return x.type === (y as QAtom).type && sameValues(x.type, x.value, (y as QAtom).value, tolerant)
    case 'vector': {
      const other = y as typeof x
      return x.type === other.type && x.items.length === other.items.length &&
        x.items.every((item, i) => sameValues(x.type, item, other.items[i], tolerant))
    }
    case 'list': {
      const other = y as typeof x
      return x.items.length === other.items.length && x.items.every((item, i) => matches(item, other.items[i], tolerant))
    }
    case 'dict': {
      const other = y as typeof x
      return matches(x.keys, other.keys, tolerant) && matches(x.values, other.values, tolerant)
    }
    case 'table': {
      const other = y as typeof x
      return x.names.join() === other.names.join() && x.cols.every((col, i) => matches(col, other.cols[i], tolerant))
    }
    case 'keyed': {
      const other = y as typeof x
      return matches(x.key, other.key, tolerant) && matches(x.value, other.value, tolerant)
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
  '~': { dyad: (x, y) => bool(matches(x, y, true)) },
}
