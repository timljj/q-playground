import { QError } from '../errors'
import { checkLength } from '../limits'
import {
  bool, concat, count, fromItems, isAtom, list, long, longs, nullOf, table, toItems, vec,
  type BuiltinTable, type QValue,
} from '../values'
import { mapAtoms } from './arithmetic'
import { membershipTest } from './keys'
import { indexInto, joinKeyed, tableRow } from './dictTable'
import { isIntegralType } from '../types/info'

// til n: the longs 0 .. n-1. n may be a boolean, short, int or long (til 1b is ,0).
function til(x: QValue): QValue {
  if (!isAtom(x) || !isIntegralType(x.type)) throw new QError('type')
  const n = x.value as number
  if (!(n >= 0)) throw new QError('domain') // negative, and a null (NaN) too
  checkLength(n)
  return longs(Array.from({ length: n }, (_, i) => i))
}

const countOf = (x: QValue): QValue => long(count(x))

// The item at one end of a list: index 0 for `first`, the last index for `last`.
function endItem(x: QValue, atEnd: boolean): QValue {
  if (isAtom(x)) return x
  if (x.tag === 'dict') return endItem(x.values, atEnd)
  if (x.tag === 'table') return tableRow(x, atEnd ? count(x) - 1 : 0) // a row as a dictionary
  if (x.tag === 'keyed') return tableRow(x.value, atEnd ? count(x) - 1 : 0) // its value part, without the key
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('nyi')
  const items = toItems(x)
  if (items.length > 0) return items[atEnd ? items.length - 1 : 0]
  return x.tag === 'vector' ? nullOf(x.type) : list([]) // empty: a null of the right type
}

// A one-item list holding x; an atom becomes a one-item typed vector.
const oneItem = (x: QValue): QValue => (isAtom(x) ? vec(x.type, [x.value]) : list([x]))

// enlist x makes a one-item list. A dictionary with symbol keys becomes a one-row table instead.
function enlist(x: QValue): QValue {
  if (x.tag !== 'dict') return oneItem(x)
  if (x.keys.tag !== 'vector' || x.keys.type !== 'symbol') throw new QError('type') // column names are symbols
  return table(x.keys.items as string[], toItems(x.values).map(oneItem)) // each value becomes a one-cell column
}

// raze flattens one level of nesting: (1 2;3 4) becomes 1 2 3 4.
function raze(x: QValue): QValue {
  if (x.tag !== 'list') return x
  checkLength(x.items.reduce((total, item) => total + (item.tag === 'vector' || item.tag === 'list' ? count(item) : 1), 0))
  const flat = x.items.flatMap((item) => (item.tag === 'vector' || item.tag === 'list' ? toItems(item) : [item]))
  return flat.length === 0 ? list([]) : fromItems(flat)
}

// where 0110b gives the positions of the 1s: 1 2. On an integer vector each index is
// repeated by its count: where 2 0 1 gives 0 0 2. On a dictionary the answer is made of its keys.
export function where(x: QValue): QValue {
  if (x.tag === 'dict') return indexInto(x.keys, [where(x.values)])
  if (x.tag !== 'vector' || !isIntegralType(x.type)) throw new QError('type')
  const counts = x.items as number[] // integer types are always stored as numbers
  // A negative or null (NaN) count makes no sense; this check also avoids a huge array allocation.
  if (counts.some((n) => !(n >= 0))) throw new QError('domain')
  checkLength(counts.reduce((total, n) => total + n, 0)) // the result would hold this many items
  // flatMap turns each count into that many copies of its position.
  const positions = counts.flatMap((n, i) => Array<number>(n).fill(i))
  return longs(positions)
}

// x,y joins lists; dicts merge and tables append.
function join(x: QValue, y: QValue): QValue {
  const merged = joinKeyed(x, y)
  if (merged) return merged
  checkLength(count(x) + count(y)) // refuse a huge result before building it
  return concat(x, y)
}

// x in y. When y is a general list with a list among its items, x is tested as one whole item of y
// (type-sensitively, like ~). Otherwise each atom of x is tested separately.
function member(x: QValue, y: QValue): QValue {
  const items = toItems(y)
  if (!isAtom(x) && items.some((item) => !isAtom(item))) return bool(membershipTest(items)(x))
  const isIn = membershipTest(toItems(y).filter(isAtom)) // only atoms of y can match an atom of x
  return mapAtoms(x, (a) => bool(isIn(a)), 'boolean')
}

export const listBuiltins: BuiltinTable = {
  til: { monad: til },
  count: { monad: countOf },
  first: { monad: (x) => endItem(x, false) },
  last: { monad: (x) => endItem(x, true) },
  // enlist[a;b;c] with several arguments makes a list of them
  enlist: { monad: enlist, dyad: (x, y) => fromItems([x, y]), variadic: (args) => fromItems(args) },
  raze: { monad: raze },
  where: { monad: where },
  ',': { monad: enlist, dyad: join },
  in: { dyad: member },
}
