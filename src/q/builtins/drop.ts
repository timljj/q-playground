import { QError } from '../errors'
import {
  count, dict, fromItems, isAtom, isListLike, isTable, list, table, toItems,
  type BuiltinTable, type QDict, type QTable, type QValue, type QVector,
} from '../values'
import { atomsEqual } from './compare'
import { sliceOf } from './slicing'

// The number inside a long atom; anything else is a type error.
function longOf(x: QValue): number {
  if (!isAtom(x) || x.type !== 'long' || Number.isNaN(x.value)) throw new QError('type')
  return x.value as number
}

const isLongAtom = (x: QValue): boolean => isAtom(x) && x.type === 'long' && !Number.isNaN(x.value)

// n_y drops the first n items of y (the last n when n is negative); y may also be a dictionary or a table.
function dropItems(n: number, y: QValue): QValue {
  const length = count(y)
  return n >= 0 ? sliceOf(y, n, length) : sliceOf(y, 0, length + n)
}

// x_i with x a list and i a position: the list without its item at i (an out-of-range i changes nothing).
function dropAt(x: QValue, position: number): QValue {
  const length = count(x)
  const kept = [...Array(length).keys()].filter((i) => i !== position)
  return fromItems(kept.map((i) => toItems(x)[i]))
}

// A cut: positions x are the starts of the pieces, each running to the next start (the last to the end of y).
function cutAt(starts: QVector, y: QValue): QValue {
  const length = count(y)
  const positions = starts.items as number[] // a long vector holds numbers
  const ascending = positions.every((p, i) => p >= 0 && p <= length && (i === 0 || p >= positions[i - 1]))
  if (!ascending) throw new QError('domain')
  return list(positions.map((start, i) => sliceOf(y, start, i + 1 < positions.length ? positions[i + 1] : length)))
}

// The symbols named by a symbol atom or vector, or undefined when x is anything else.
function symbolsOf(x: QValue): string[] | undefined {
  if (isAtom(x) && x.type === 'symbol') return [x.value as string]
  if (x.tag === 'vector' && x.type === 'symbol') return x.items as string[]
  return undefined
}

// `a`b _ t removes the named columns of table t.
function dropColumns(names: string[], t: QTable): QTable {
  const kept = t.names.map((_, i) => i).filter((i) => !names.includes(t.names[i]))
  return table(kept.map((i) => t.names[i]), kept.map((i) => t.cols[i]))
}

// d_k removes the entries of dictionary d whose key is k (or any key of a list k).
function deleteKeys(d: QDict, keys: QValue): QDict {
  const doomed = isAtom(keys) ? [keys] : toItems(keys)
  const values = toItems(d.values)
  const entries = toItems(d.keys).map((key, i) => ({ key, value: values[i] }))
  const kept = entries.filter((entry) => !doomed.some((k) => isAtom(k) && isAtom(entry.key) && atomsEqual(k, entry.key)))
  return dict(fromItems(kept.map((e) => e.key)), fromItems(kept.map((e) => e.value)))
}

// x_y: drop (a long atom n), cut (a long vector), delete an item (a list x and a long atom y),
// delete dictionary keys, or drop table columns (symbols on the left).
export function drop(x: QValue, y: QValue): QValue {
  if (y.tag === 'dict') return isLongAtom(x) ? dropItems(longOf(x), y) : deleteKeys(y, x)
  if (x.tag === 'dict') return deleteKeys(x, y)
  const columns = symbolsOf(x)
  if (columns && isTable(y)) return dropColumns(columns, y)
  if (isListLike(x) && isLongAtom(y)) return dropAt(x, longOf(y))
  if (x.tag === 'vector' && x.type === 'long') {
    if (!isListLike(y) && !isTable(y)) throw new QError('type')
    return cutAt(x, y)
  }
  if (!isListLike(y) && !isTable(y)) throw new QError('type')
  return dropItems(longOf(x), y)
}

// n cut y: pieces of n items each (the last may be shorter); a long vector on the left cuts as _ does.
function cutKeyword(x: QValue, y: QValue): QValue {
  if (x.tag === 'vector') return drop(x, y)
  const size = longOf(x)
  if (size <= 0) throw new QError('domain')
  if (!isListLike(y)) throw new QError('type')
  const length = count(y)
  const pieces = Array.from({ length: Math.ceil(length / size) }, (_, i) => sliceOf(y, i * size, (i + 1) * size))
  return list(pieces)
}

export const dropBuiltins: BuiltinTable = {
  _: { dyad: drop },
  cut: { dyad: cutKeyword },
}
