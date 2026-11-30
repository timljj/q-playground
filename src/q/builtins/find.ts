import { QError } from '../errors'
import { checkLength } from '../limits'
import {
  fromItems, isAtom, long, longs, nullOf, toItems, vec,
  list, type BuiltinTable, type QAtom, type QDict, type QValue,
} from '../values'
import { atomsEqual, matches } from './compare'

// Whether two items are the same: atoms by value (numbers compare across long/float), the rest structurally.
const sameItem = (a: QValue, b: QValue): boolean => (isAtom(a) && isAtom(b) ? atomsEqual(a, b) : matches(a, b))

// x?y with x a list: the position of the first match, or the count of x when there is none.
// A general list x matches y as a whole item; for a simple list x the find is right-atomic:
// it goes into y item by item, however deeply y is nested.
function find(x: QValue, y: QValue): QValue {
  const items = toItems(x)
  const positionOf = (item: QValue): QValue => {
    const position = items.findIndex((candidate) => sameItem(candidate, item))
    return long(position < 0 ? items.length : position)
  }
  if (x.tag === 'list' || isAtom(y)) return positionOf(y)
  if (y.tag !== 'vector' && y.tag !== 'list') throw new QError('type')
  return y.items.length === 0 ? longs([]) : fromItems(toItems(y).map((item) => find(x, item)))
}

const randomBelow = (limit: number): number => Math.floor(Math.random() * limit)

// n distinct positions out of 0..limit-1, in random order (a partial Fisher-Yates shuffle).
function dealPositions(count: number, limit: number): number[] {
  if (count > limit) throw new QError('length') // cannot deal more distinct items than exist
  checkLength(limit) // the pool of candidate positions is built in full
  const pool = Array.from({ length: limit }, (_, i) => i)
  for (let i = 0; i < count; i++) {
    const swapWith = i + randomBelow(limit - i) // pick a random remaining position
    ;[pool[i], pool[swapWith]] = [pool[swapWith], pool[i]]
  }
  return pool.slice(0, count)
}

// n random positions out of 0..limit-1, repeats allowed (roll).
function rollPositions(count: number, limit: number): number[] {
  if (limit === 0 && count > 0) throw new QError('length') // nothing to pick from
  return Array.from({ length: count }, () => randomBelow(limit))
}

// n?y with a long atom n: roll n items (deal -n distinct ones when n is negative).
// y is a limit (long gives longs, float gives floats) or a list to pick items from.
function rollOrDeal(n: QValue, y: QValue): QValue {
  if (!isAtom(n) || n.type !== 'long' || Number.isNaN(n.value)) throw new QError('type')
  const count = Math.abs(n.value as number)
  checkLength(count)
  const deal = (n.value as number) < 0
  const positionsFor = (limit: number): number[] => (deal ? dealPositions(count, limit) : rollPositions(count, limit))

  if (isAtom(y) && y.type === 'long') {
    if ((y.value as number) < 0) throw new QError('domain')
    return longs(positionsFor(y.value as number))
  }
  if (isAtom(y) && y.type === 'float') {
    if (deal) throw new QError('type')
    return vec('float', Array.from({ length: count }, () => Math.random() * (y.value as number)))
  }
  if (y.tag !== 'vector' && y.tag !== 'list') throw new QError('type')
  const items = toItems(y)
  const picked = positionsFor(items.length).map((i) => items[i])
  // picking from a typed vector gives a typed vector, from a general list a general list
  return y.tag === 'vector' ? vec(y.type, picked.map((a) => (a as QAtom).value)) : fromItems(picked)
}

// d?y with a dictionary d: the key of the first value equal to y (a null key when none matches).
function findKey(d: QDict, y: QValue): QValue {
  const position = find(d.values, y)
  const keys = toItems(d.keys)
  const keyAt = (p: QValue): QValue => keys[(p as QAtom).value as number] ?? (d.keys.tag === 'vector' ? nullOf(d.keys.type) : list([]))
  return isAtom(position) ? keyAt(position) : fromItems(toItems(position).map(keyAt))
}

// x?y: find when x is a list, roll or deal when x is a long atom.
function questionMark(x: QValue, y: QValue): QValue {
  if (isAtom(x)) return rollOrDeal(x, y)
  if (x.tag === 'dict') return findKey(x, y)
  if (x.tag === 'vector' || x.tag === 'list') return find(x, y)
  throw new QError('type')
}

export const findBuiltins: BuiltinTable = {
  '?': { dyad: questionMark },
}
