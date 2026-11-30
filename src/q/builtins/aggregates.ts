import { QError } from '../errors'
import {
  atom, float, nullOf, type AtomValue, type BuiltinTable, type QAtom, type QType, type QValue,
} from '../values'
import { fitNumber, isNumericType, isTemporalType, promote } from './arithmetic'
import { infinityOf, NULL_NS } from '../types/info'
import { compareValues } from './compare'

// The raw items of an atom, vector or (empty) list together with their type.
interface Column {
  type: QType
  items: AtomValue[]
}

function columnOf(x: QValue): Column {
  if (x.tag === 'atom') return { type: x.type, items: [x.value] }
  if (x.tag === 'vector') return { type: x.type, items: x.items }
  if (x.tag === 'dict') return columnOf(x.values)
  if (x.tag === 'list' && x.items.length === 0) return { type: 'long', items: [] }
  throw new QError('type')
}

// Aggregates skip nulls (NaN, or the smallest BigInt for timestamps and timespans), as q does.
const isMissing = (v: AtomValue): boolean => (typeof v === 'number' && Number.isNaN(v)) || v === NULL_NS
const withoutNulls = (items: AtomValue[]): AtomValue[] => items.filter((v) => !isMissing(v))

// The numbers of a numeric atom, vector or dictionary, nulls (NaN) included. Other types are a type error.
export function numberColumn(x: QValue): { type: QType; numbers: number[] } {
  const { type, items } = columnOf(x)
  if (!isNumericType(type)) throw new QError('type')
  return { type, numbers: items as number[] } // safe: numeric types are stored as JS numbers
}

// The same, without the nulls.
export function numbersOf(x: QValue): { type: QType; numbers: number[] } {
  const { type, numbers } = numberColumn(x)
  return { type, numbers: withoutNulls(numbers) as number[] }
}

// The sum of timespans, which are BigInt nanoseconds (nulls are skipped). Undefined for any other type.
function sumTimespans(x: QValue): QValue | undefined {
  const { type, items } = columnOf(x)
  if (type !== 'timespan') return undefined
  return atom('timespan', (withoutNulls(items) as bigint[]).reduce((a, b) => a + b, 0n))
}

function sum(x: QValue): QValue {
  const spans = x.tag === 'atom' || x.tag === 'vector' ? sumTimespans(x) : undefined
  if (spans) return spans
  const { type, numbers } = numbersOf(x)
  const resultType = promote(type, type) // booleans, bytes and shorts add up to an int; other types keep their type
  return atom(resultType, fitNumber(resultType, numbers.reduce((a, b) => a + b, 0)))
}

function avg(x: QValue): QValue {
  const { numbers } = numbersOf(x)
  if (numbers.length === 0) return float(NaN) // the average of nothing is the float null
  return float(numbers.reduce((a, b) => a + b, 0) / numbers.length)
}

// What min or max gives for nothing: the opposite infinity (max of nothing is -0W), or a null for types without one.
function emptyExtreme(type: QType, sign: -1 | 1): QAtom {
  const infinity = infinityOf(type)
  if (infinity === undefined) return nullOf(type)
  return atom(type, sign > 0 ? negateValue(infinity) : infinity)
}

const negateValue = (v: AtomValue): AtomValue => (typeof v === 'bigint' ? -v : -(v as number))

// min or max: pick the extreme item; `sign` is -1 for min and +1 for max.
function extreme(x: QValue, sign: -1 | 1): QValue {
  const { type, items } = columnOf(x)
  if (!isNumericType(type) && !isTemporalType(type) && type !== 'symbol' && type !== 'char') {
    throw new QError('type')
  }
  const present = withoutNulls(items)
  if (present.length === 0) return emptyExtreme(type, sign)
  const best = present.reduce((a, b) => (compareValues(b, a) * sign > 0 ? b : a))
  return atom(type, best)
}

export const aggregateBuiltins: BuiltinTable = {
  sum: { monad: sum },
  avg: { monad: avg },
  min: { monad: (x) => extreme(x, -1) },
  max: { monad: (x) => extreme(x, 1) },
}
