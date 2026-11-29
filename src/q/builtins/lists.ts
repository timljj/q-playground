import { QError } from '../errors'
import {
  bool, concat, count, fromItems, isAtom, list, long, longs, nullOf, toItems, vec,
  type BuiltinTable, type QValue,
} from '../values'
import { mapAtoms } from './arithmetic'
import { atomsEqual } from './compare'
import { joinKeyed } from './dictTable'

// The number inside a long atom; anything else is a type error.
function longValue(x: QValue): number {
  if (!isAtom(x) || x.type !== 'long') throw new QError('type')
  return x.value as number
}

// til n: the longs 0 .. n-1.
function til(x: QValue): QValue {
  const n = longValue(x)
  if (n < 0) throw new QError('domain')
  return longs(Array.from({ length: n }, (_, i) => i))
}

const countOf = (x: QValue): QValue => long(count(x))

// The item at one end of a list: index 0 for `first`, the last index for `last`.
function endItem(x: QValue, atEnd: boolean): QValue {
  if (isAtom(x)) return x
  if (x.tag === 'dict') return endItem(x.values, atEnd)
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('nyi')
  const items = toItems(x)
  if (items.length > 0) return items[atEnd ? items.length - 1 : 0]
  return x.tag === 'vector' ? nullOf(x.type) : list([]) // empty: a null of the right type
}

// enlist x makes a one-item list; an atom becomes a one-item typed vector.
const enlist = (x: QValue): QValue => (isAtom(x) ? vec(x.type, [x.value]) : list([x]))

// raze flattens one level of nesting: (1 2;3 4) becomes 1 2 3 4.
function raze(x: QValue): QValue {
  if (x.tag !== 'list') return x
  const flat = x.items.flatMap((item) => (item.tag === 'vector' || item.tag === 'list' ? toItems(item) : [item]))
  return flat.length === 0 ? list([]) : fromItems(flat)
}

// where 0110b gives the positions of the 1s: 1 2. On a long vector each index is
// repeated by its count: where 2 0 1 gives 0 0 2.
function where(x: QValue): QValue {
  if (x.tag !== 'vector' || (x.type !== 'boolean' && x.type !== 'long')) throw new QError('type')
  const counts = x.items as number[] // boolean and long items are always numbers
  // A negative or null (NaN) count makes no sense; this check also avoids a huge array allocation.
  if (counts.some((n) => !(n >= 0))) throw new QError('domain')
  // flatMap turns each count into that many copies of its position.
  const positions = counts.flatMap((n, i) => Array<number>(n).fill(i))
  return longs(positions)
}

// x,y joins lists; dicts merge and tables append.
function join(x: QValue, y: QValue): QValue {
  return joinKeyed(x, y) ?? concat(x, y)
}

// n#y takes the first n items (the last n when n is negative), cycling if y is short.
function take(n: QValue, y: QValue): QValue {
  const wanted = longValue(n)
  const source = isAtom(y) ? vec(y.type, [y.value]) : y
  if (source.tag !== 'vector' && source.tag !== 'list') throw new QError('type')
  const length = count(source)
  const size = Math.abs(wanted)
  const offset = wanted < 0 ? length - size : 0
  // Index with positive modulo so negative offsets wrap around correctly.
  const positions = Array.from({ length: length === 0 ? 0 : size }, (_, i) => (((offset + i) % length) + length) % length)
  const items = toItems(source)
  const picked = positions.map((p) => items[p])
  if (source.tag === 'vector') return vec(source.type, picked.map((a) => (a as { value: number | string }).value))
  return fromItems(picked)
}

// x in y: is each atom of x a member of y?
function member(x: QValue, y: QValue): QValue {
  const pool = toItems(y)
  return mapAtoms(x, (a) => bool(pool.some((p) => isAtom(p) && atomsEqual(a, p))), 'boolean')
}

export const listBuiltins: BuiltinTable = {
  til: { monad: til },
  count: { monad: countOf },
  first: { monad: (x) => endItem(x, false) },
  last: { monad: (x) => endItem(x, true) },
  enlist: { monad: enlist },
  raze: { monad: raze },
  where: { monad: where },
  ',': { monad: enlist, dyad: join },
  '#': { dyad: take },
  in: { dyad: member },
}
