import { QError } from '../errors'
import {
  atom, float, nullOf, type AtomValue, type BuiltinTable, type QType, type QValue,
} from '../values'
import { isNumericType, isTemporalType } from './arithmetic'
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

// Aggregates skip nulls (NaN), as q does.
const withoutNulls = (items: AtomValue[]): AtomValue[] => items.filter((v) => !(typeof v === 'number' && Number.isNaN(v)))

// Only booleans, longs and floats can be added or averaged.
function numbersOf(x: QValue): { type: QType; numbers: number[] } {
  const { type, items } = columnOf(x)
  if (!isNumericType(type)) throw new QError('type')
  return { type, numbers: withoutNulls(items) as number[] }
}

function sum(x: QValue): QValue {
  const { type, numbers } = numbersOf(x)
  const total = numbers.reduce((a, b) => a + b, 0)
  return atom(type === 'float' ? 'float' : 'long', total) // booleans add up to a long
}

function avg(x: QValue): QValue {
  const { numbers } = numbersOf(x)
  if (numbers.length === 0) return float(NaN) // the average of nothing is the float null
  return float(numbers.reduce((a, b) => a + b, 0) / numbers.length)
}

// min or max: pick the extreme item; `sign` is -1 for min and +1 for max.
function extreme(x: QValue, sign: -1 | 1): QValue {
  const { type, items } = columnOf(x)
  if (!isNumericType(type) && !isTemporalType(type) && type !== 'symbol' && type !== 'char') {
    throw new QError('type')
  }
  const present = withoutNulls(items)
  if (present.length === 0) return nullOf(type)
  const best = present.reduce((a, b) => (compareValues(b, a) * sign > 0 ? b : a))
  return atom(type, best)
}

export const aggregateBuiltins: BuiltinTable = {
  sum: { monad: sum },
  avg: { monad: avg },
  min: { monad: (x) => extreme(x, -1) },
  max: { monad: (x) => extreme(x, 1) },
}
