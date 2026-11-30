import { QError } from '../errors'
import {
  dict, fromItems, isAtom, toItems, vec,
  type ApplyFn, type QAtom, type QDict, type QList, type QValue, type QVector,
} from '../values'
import { atomsEqual } from './compare'
import { indexInto } from './dictTable'

// The values to store at `howMany` positions: one value is repeated (broadcast),
// several must be given as a list with exactly that many items.
function valuesFor(howMany: number, single: boolean, value: QValue): QValue[] {
  if (single) return [value]
  if (isAtom(value)) return Array<QValue>(howMany).fill(value)
  if (value.tag !== 'vector' && value.tag !== 'list') throw new QError('type')
  if (toItems(value).length !== howMany) throw new QError('length')
  return toItems(value)
}

// The positions named by a long index (an atom or a vector); anything else is a type error.
function positionsOf(index: QValue): number[] {
  if (isAtom(index) && index.type === 'long') return [index.value as number]
  if (index.tag === 'vector' && index.type === 'long') return index.items as number[]
  throw new QError('type')
}

// Store `value` at the given positions of a vector or list. A typed vector only accepts its own type;
// a general list that ends up holding one type becomes a typed vector again, as in q.
function amendList(x: QVector | QList, index: QValue, value: QValue): QValue {
  const positions = positionsOf(index)
  const newValues = valuesFor(positions.length, isAtom(index), value)
  const items = [...toItems(x)]
  if (positions.some((p) => p < 0 || p >= items.length)) throw new QError('length')
  positions.forEach((p, i) => {
    items[p] = newValues[i]
  })
  if (x.tag === 'list') return fromItems(items)
  const sameType = items.every((item) => isAtom(item) && item.type === x.type)
  if (!sameType) throw new QError('type')
  return vec(x.type, (items as QAtom[]).map((a) => a.value))
}

// d[k]:v replaces the value of an existing key or adds a new entry (an "upsert").
function amendDict(d: QDict, index: QValue, value: QValue): QValue {
  const keys = isAtom(index) ? [index] : toItems(index)
  const newValues = valuesFor(keys.length, isAtom(index), value)
  const allKeys = [...toItems(d.keys)]
  const allValues = [...toItems(d.values)]
  keys.forEach((key, i) => {
    const position = allKeys.findIndex((k) => isAtom(k) && isAtom(key) && atomsEqual(k, key))
    if (position >= 0) allValues[position] = newValues[i]
    else {
      allKeys.push(key)
      allValues.push(newValues[i])
    }
  })
  return dict(fromItems(allKeys), fromItems(allValues))
}

// x[i;j;...]:value — returns a new x with the value stored at that path.
export function amendAt(x: QValue, path: QValue[], value: QValue): QValue {
  const [index, ...deeper] = path
  if (deeper.length > 0) {
    if (!isAtom(index)) throw new QError('nyi') // only one position per step of a deeper path
    const inner = amendAt(indexInto(x, [index]), deeper, value)
    return amendAt(x, [index], inner)
  }
  if (x.tag === 'dict') return amendDict(x, index, value)
  if (x.tag === 'vector' || x.tag === 'list') return amendList(x, index, value)
  throw new QError('type') // atoms, tables and functions cannot be amended this way
}

// Replace x at one position by f applied to the old item (and to y when y is given).
function amendOnce(x: QValue, index: QValue, f: QValue, y: QValue | undefined, apply: ApplyFn): QValue {
  const old = indexInto(x, [index])
  return amendAt(x, [index], apply(f, y === undefined ? [old] : [old, y]))
}

// Amend with a function along a path. With a one-step path every named position is amended in turn,
// so a repeated position accumulates (@[1 2 3;0 0;+;1] is 3 2 3); y gives one value per position.
export function amendWithFunction(x: QValue, path: QValue[], f: QValue, y: QValue | undefined, apply: ApplyFn): QValue {
  if (path.length > 1 || isAtom(path[0])) {
    const old = indexInto(x, path)
    return amendAt(x, path, apply(f, y === undefined ? [old] : [old, y]))
  }
  const positions = toItems(path[0])
  const values = y === undefined ? positions.map(() => undefined) : valuesFor(positions.length, false, y)
  return positions.reduce((amended, position, i) => amendOnce(amended, position, f, values[i], apply), x)
}
