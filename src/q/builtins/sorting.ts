import { QError } from '../errors'
import { TYPE_INFO } from '../types/info'
import {
  count, dict, fromItems, isAtom, isListLike, isTable, list, longs, toItems, vec,
  type BuiltinTable, type QAtom, type QTable, type QValue,
} from '../values'
import { compareValues } from './compare'
import { selectRows } from './dictTable'
import { rowKeys, structuralKey } from './keys'

// ---------- sorting ----------

// How an item ranks when a mixed list is sorted: atoms first, by datatype (boolean, then long, char, date ...),
// then lists. Within one rank the values decide.
const rankOf = (item: QValue): number => (item.tag === 'atom' ? TYPE_INFO[item.type].code : 100)

// Order two items of a list: by rank first, then atoms by value and lists item by item (a shorter list first).
function compareItems(a: QValue, b: QValue): number {
  if (rankOf(a) !== rankOf(b)) return rankOf(a) - rankOf(b)
  if (isAtom(a) && isAtom(b)) return compareValues(a.value, b.value)
  const [left, right] = [toItems(a), toItems(b)]
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const order = compareItems(left[i], right[i])
    if (order !== 0) return order
  }
  return left.length - right.length
}

// The positions that would put x in order. The sort is stable: equal items keep their original order,
// also when sorting downwards (as q's idesc does).
function sortedOrder(x: QValue, descending: boolean): number[] {
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  const items = toItems(x)
  const direction = descending ? -1 : 1
  return items
    .map((_, position) => position)
    .sort((a, b) => direction * compareItems(items[a], items[b]) || a - b)
}

// x rearranged so that its items (or the rows of a table) appear in the order of the given positions.
function reorder(x: QValue, order: number[]): QValue {
  if (isTable(x)) return selectRows(x, order)
  if (x.tag === 'vector') return vec(x.type, order.map((i) => x.items[i]))
  const items = toItems(x)
  return fromItems(order.map((i) => items[i]))
}

// asc and desc: a dictionary is sorted by its values and keeps each key with its value.
const sortBy = (descending: boolean) => (x: QValue): QValue => {
  if (x.tag !== 'dict') return reorder(x, sortedOrder(x, descending))
  const order = sortedOrder(x.values, descending)
  return dict(reorder(x.keys, order), reorder(x.values, order))
}
const orderBy = (descending: boolean) => (x: QValue): QValue => longs(sortedOrder(x, descending))

// ---------- reverse, distinct, group, rotate ----------

// reverse x: the items in the opposite order (atoms are unchanged).
export function reverse(x: QValue): QValue {
  if (isAtom(x)) return x
  if (x.tag === 'dict') return dict(reverse(x.keys), reverse(x.values))
  if (!isListLike(x) && !isTable(x)) throw new QError('type')
  return reorder(x, Array.from({ length: count(x) }, (_, i) => count(x) - 1 - i))
}

// distinct x: each different item once, in order of first appearance. For a table: its distinct rows.
export function distinct(x: QValue): QValue {
  if (isTable(x)) return distinctRows(x)
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  const seen = new Set<string>() // keys of the items met so far
  const firsts = toItems(x).filter((item) => {
    const key = structuralKey(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return x.tag === 'vector' ? vec(x.type, firsts.map((a) => (a as QAtom).value)) : fromItems(firsts)
}

// The rows of a table with the repeated rows left out.
function distinctRows(t: QTable): QValue {
  const seen = new Set<string>() // keys of the rows met so far
  const keptRows = rowKeys(t.cols).flatMap((key, row) => {
    if (seen.has(key)) return []
    seen.add(key)
    return [row]
  })
  return selectRows(t, keptRows)
}

// group x: a dictionary from each distinct item to the positions where it occurs.
function group(x: QValue): QValue {
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  const firsts: QValue[] = []
  const positions: number[][] = []
  const slotOf = new Map<string, number>() // item key -> index into firsts and positions
  toItems(x).forEach((item, i) => {
    const key = structuralKey(item)
    const slot = slotOf.get(key)
    if (slot !== undefined) positions[slot].push(i)
    else {
      slotOf.set(key, firsts.length)
      firsts.push(item)
      positions.push([i])
    }
  })
  const keys = x.tag === 'vector' ? vec(x.type, firsts.map((a) => (a as QAtom).value)) : fromItems(firsts)
  return dict(keys, list(positions.map(longs)))
}

// n rotate x moves the first n items to the end (a negative n moves the last ones to the front).
function rotate(n: QValue, x: QValue): QValue {
  if (!isAtom(n) || n.type !== 'long' || Number.isNaN(n.value)) throw new QError('type')
  if (!isListLike(x) && !isTable(x)) throw new QError('type')
  const length = count(x)
  if (length === 0) return x
  const shift = (((n.value as number) % length) + length) % length // a positive shift in 0..length-1
  return reorder(x, Array.from({ length }, (_, i) => (i + shift) % length))
}

export const sortingBuiltins: BuiltinTable = {
  asc: { monad: sortBy(false) },
  desc: { monad: sortBy(true) },
  iasc: { monad: orderBy(false) },
  idesc: { monad: orderBy(true) },
  reverse: { monad: reverse },
  distinct: { monad: distinct },
  group: { monad: group },
  rotate: { dyad: rotate },
}
