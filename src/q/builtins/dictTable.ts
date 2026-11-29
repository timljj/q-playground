import { QError } from '../errors'
import {
  atom, concat, count, dict, fromItems, isAtom, isTable, keyed, list, longs, nullOf, syms, table, toItems, vec,
  type BuiltinTable, type QAtom, type QDict, type QKeyed, type QList, type QTable, type QValue, type QVector,
} from '../values'
import { atomsEqual } from './compare'

const isListLike = (v: QValue): v is QVector | QList => v.tag === 'vector' || v.tag === 'list'

// ---------- tables ----------

// Build a table from named columns. Atoms are repeated to match the longest
// column; columns that are lists must all have the same length.
export function buildTable(names: string[], cols: QValue[]): QTable {
  const lengths = cols.filter(isListLike).map(count)
  const rows = lengths.length === 0 ? 1 : lengths[0]
  if (lengths.some((n) => n !== rows)) throw new QError('length')
  const columns = cols.map((col) => {
    if (isAtom(col)) return vec(col.type, Array<number | string>(rows).fill(col.value))
    if (!isListLike(col)) throw new QError('type')
    return col
  })
  return table(names, columns)
}

// A new table holding only the given rows, in the given order.
export function selectRows(t: QTable, rows: number[]): QTable {
  const rowIndex = longs(rows)
  return table(t.names, t.cols.map((col) => indexInto(col, [rowIndex])))
}

// Row i of a table as a dict from column name to value.
function tableRow(t: QTable, i: number): QDict {
  return dict(syms(t.names), fromItems(t.cols.map((col) => indexInto(col, [atom('long', i)]))))
}

// A keyed table seen as one plain table (key columns first).
export function unkey(k: QKeyed): QTable {
  return table([...k.key.names, ...k.value.names], [...k.key.cols, ...k.value.cols])
}

// ---------- indexing ----------

function requireLong(idx: QValue): void {
  const isLong = (idx.tag === 'atom' || idx.tag === 'vector') && idx.type === 'long'
  if (!isLong) throw new QError('type')
}

// x i for vectors and general lists; out-of-range positions give nulls.
function indexListLike(x: QVector | QList, idx: QValue): QValue {
  requireLong(idx)
  const nullItem = (): QValue => (x.tag === 'vector' ? nullOf(x.type) : list([]))
  const itemAt = (i: number): QValue => {
    if (i < 0 || i >= x.items.length) return nullItem()
    return x.tag === 'vector' ? atom(x.type, x.items[i]) : x.items[i]
  }
  if (isAtom(idx)) return itemAt(idx.value as number)
  const positions = (idx as QVector).items as number[]
  if (x.tag === 'vector') {
    return vec(x.type, positions.map((i) => (itemAt(i) as QAtom).value))
  }
  return fromItems(positions.map(itemAt))
}

// d k looks the key up; a missing key gives a null of the value type.
function indexDict(d: QDict, key: QValue): QValue {
  if (!isAtom(key)) return fromItems(toItems(key).map((k) => indexDict(d, k)))
  const position = toItems(d.keys).findIndex((k) => isAtom(k) && atomsEqual(k, key))
  if (position >= 0) return toItems(d.values)[position]
  return d.values.tag === 'vector' ? nullOf(d.values.type) : list([])
}

// t `col gives the column; t 0 gives a row dict; t 0 1 gives a table of those rows.
function indexTable(t: QTable, idx: QValue): QValue {
  if (isAtom(idx) && idx.type === 'symbol') {
    const position = t.names.indexOf(idx.value as string)
    if (position < 0) throw new QError('type')
    return t.cols[position]
  }
  requireLong(idx)
  return isAtom(idx) ? tableRow(t, idx.value as number) : selectRows(t, (idx as QVector).items as number[])
}

// The meaning of `x[a;b]` and `x a` when x is data rather than a function.
export function indexInto(x: QValue, args: QValue[]): QValue {
  const [first, ...rest] = args
  let result: QValue
  if (first.tag === 'null') result = x // x[::] means everything
  else if (isListLike(x)) result = indexListLike(x, first)
  else if (x.tag === 'dict') result = indexDict(x, first)
  else if (isTable(x)) result = indexTable(x, first)
  else if (x.tag === 'keyed') throw new QError('nyi')
  else throw new QError('type') // atoms cannot be indexed
  return rest.length === 0 ? result : indexInto(result, rest) // x[i;j] means (x i) j
}

// ---------- dict and table verbs ----------

// keys!values builds a dict; n!table makes the first n columns the key.
function makeDict(x: QValue, y: QValue): QValue {
  if (isAtom(x) && x.type === 'long') return keyTable(x.value as number, y)
  if (isAtom(x) && isAtom(y)) return dict(vec(x.type, [x.value]), vec(y.type, [y.value])) // one-entry dict
  if (!isListLike(x) || !isListLike(y)) throw new QError('type')
  if (count(x) !== count(y)) throw new QError('length')
  return dict(x, y)
}

function keyTable(columns: number, y: QValue): QValue {
  if (y.tag === 'keyed' && columns === 0) return unkey(y) // 0!keyed removes the key
  if (!isTable(y)) throw new QError('type')
  if (columns < 1 || columns >= y.names.length) throw new QError('domain')
  const keyPart = table(y.names.slice(0, columns), y.cols.slice(0, columns))
  const valuePart = table(y.names.slice(columns), y.cols.slice(columns))
  return keyed(keyPart, valuePart)
}

// flip turns a dict of columns into a table, a table into a dict, and transposes a list of lists.
function flip(x: QValue): QValue {
  if (x.tag === 'dict') {
    if (x.keys.tag !== 'vector' || x.keys.type !== 'symbol') throw new QError('type')
    return buildTable(x.keys.items as string[], toItems(x.values))
  }
  if (isTable(x)) return dict(syms(x.names), list(x.cols))
  if (x.tag === 'list' && x.items.every(isListLike)) return transpose(x.items)
  throw new QError('type')
}

function transpose(rows: QValue[]): QValue {
  const width = rows.length === 0 ? 0 : count(rows[0])
  if (rows.some((row) => count(row) !== width)) throw new QError('length')
  const columns = Array.from({ length: width }, (_, j) => fromItems(rows.map((row) => toItems(row)[j])))
  return list(columns)
}

// d1,d2 merges dicts (the right side wins); t1,t2 appends tables with the same columns.
export function joinKeyed(x: QValue, y: QValue): QValue | undefined {
  if (x.tag === 'dict' && y.tag === 'dict') return mergeDicts(x, y)
  if (isTable(x) && isTable(y)) return appendTables(x, y)
  if (x.tag === 'keyed' || y.tag === 'keyed') throw new QError('nyi')
  return undefined // not dict/table data: the caller joins as plain lists
}

function mergeDicts(a: QDict, b: QDict): QDict {
  const keys = toItems(a.keys)
  const values = toItems(a.values)
  toItems(b.keys).forEach((key, i) => {
    const position = keys.findIndex((k) => isAtom(k) && isAtom(key) && atomsEqual(k, key))
    if (position >= 0) values[position] = toItems(b.values)[i]
    else {
      keys.push(key)
      values.push(toItems(b.values)[i])
    }
  })
  return dict(fromItems(keys), fromItems(values))
}

function appendTables(a: QTable, b: QTable): QTable {
  if (a.names.join() !== b.names.join()) throw new QError('type')
  return table(a.names, a.cols.map((col, i) => concat(col, b.cols[i])))
}

export const dictTableBuiltins: BuiltinTable = {
  '!': { dyad: makeDict },
  flip: { monad: flip },
}
