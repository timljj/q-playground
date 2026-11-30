import { QError } from '../errors'
import {
  atom, concat, count, dict, fromItems, isAtom, isListLike, isTable, keyed, list, longs, nullOf, syms, table, toItems, vec,
  type ApplyFn, type AtomValue, type BuiltinTable, type QAtom, type QDict, type QKeyed, type QList, type QTable, type QValue, type QVector,
} from '../values'
import type { Session } from '../environment'
import { atomsEqual } from './compare'
import { atomKey } from './keys'

// ---------- tables ----------

// Build a table from named columns. Atoms are repeated to match the longest
// column; columns that are lists must all have the same length.
export function buildTable(names: string[], cols: QValue[]): QTable {
  const lengths = cols.filter(isListLike).map(count)
  const rows = lengths.length === 0 ? 1 : lengths[0]
  if (lengths.some((n) => n !== rows)) throw new QError('length')
  const columns = cols.map((col) => {
    if (isAtom(col)) return vec(col.type, Array<AtomValue>(rows).fill(col.value))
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
export function tableRow(t: QTable, i: number): QDict {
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

// ---------- keyed tables ----------

// The text that stands for one row's key atoms: equal keys (compared by value) give equal text.
const keyText = (keyAtoms: QValue[]): string => keyAtoms.map((a) => atomKey(a as QAtom)).join('')

// For each keyed table, a map from key text to the first row with that key. It is built once per table
// (the WeakMap forgets it when the table is no longer used), so each lookup is one Map read, not a scan.
const rowIndexes = new WeakMap<QKeyed, Map<string, number>>()
function rowIndexOf(k: QKeyed): Map<string, number> {
  const cached = rowIndexes.get(k)
  if (cached) return cached
  const columns = k.key.cols.map(toItems)
  const index = new Map<string, number>()
  for (let row = count(k.key) - 1; row >= 0; row--) index.set(keyText(columns.map((column) => column[row])), row) // going backwards leaves the first row
  rowIndexes.set(k, index)
  return index
}

// The row of a keyed table whose key columns equal the given atoms (one per key column); -1 when there is none.
function findKeyRow(k: QKeyed, keyAtoms: QValue[]): number {
  if (!keyAtoms.every(isAtom)) throw new QError('type')
  return rowIndexOf(k).get(keyText(keyAtoms)) ?? -1
}

// The key atoms of each lookup that one argument stands for: an atom or a list of atoms for a single key
// column, a list holding one atom per key column for several, or a table of keys (one lookup per row).
function lookupKeys(k: QKeyed, arg: QValue): { keys: QValue[][]; many: boolean } {
  const columns = k.key.names.length
  if (isTable(arg)) {
    if (arg.cols.length !== columns) throw new QError('length')
    return { keys: Array.from({ length: count(arg) }, (_, row) => arg.cols.map((col) => toItems(col)[row])), many: true }
  }
  if (columns > 1) {
    if (!isListLike(arg) || count(arg) !== columns) throw new QError('length')
    return { keys: [toItems(arg)], many: false }
  }
  return isAtom(arg) ? { keys: [[arg]], many: false } : { keys: toItems(arg).map((item) => [item]), many: true }
}

// kt[k] is the value row for the key (a dictionary; nulls when the key is missing), and for several keys
// or a table of keys the table of value rows. With several key columns the keys may be separate arguments.
function indexKeyed(k: QKeyed, args: QValue[]): QValue {
  const columns = k.key.names.length
  const used = columns > 1 && args.length >= columns ? columns : 1
  const arg = used > 1 ? fromItems(args.slice(0, used)) : args[0]
  const { keys, many } = lookupKeys(k, arg)
  const rows = keys.map((keyAtoms) => findKeyRow(k, keyAtoms))
  const found = many ? selectRows(k.value, rows) : tableRow(k.value, rows[0]) // a row of -1 gives nulls
  return used < args.length ? indexInto(found, args.slice(used)) : found
}

const isSymbolList = (x: QValue): x is QAtom | QVector =>
  (x.tag === 'atom' || x.tag === 'vector') && x.type === 'symbol'

// x xkey t makes the named columns the key of t (a symbol, or a list of symbols).
// When t is given as a symbol naming a table variable, that variable is changed and the name is returned.
function xkey(x: QValue, y: QValue, _apply: ApplyFn, session: Session): QValue {
  if (isAtom(y) && y.type === 'symbol') {
    const name = y.value as string
    session.globals.set(name, keyColumns(x, variableNamed(session, name)))
    return y
  }
  return keyColumns(x, y)
}

// The value of the session variable called `name` ('name error when it does not exist).
export function variableNamed(session: Session, name: string): QValue {
  const value = session.globals.get(name)
  if (value === undefined) throw new QError(name)
  return value
}

// The table y with the columns named by x as its key.
function keyColumns(x: QValue, y: QValue): QValue {
  if (y.tag !== 'table' && y.tag !== 'keyed') throw new QError('type')
  const t = y.tag === 'keyed' ? unkey(y) : y
  if (!isSymbolList(x)) throw new QError('type')
  const names = isAtom(x) ? [x.value as string] : (x.items as string[])
  if (names.length === 0) return t
  if (names.some((name) => !t.names.includes(name))) throw new QError('type')
  const rest = t.names.filter((name) => !names.includes(name))
  if (rest.length === 0) throw new QError('domain') // like 1!, at least one column must stay a value
  const pick = (list: string[]): QTable => table(list, list.map((name) => t.cols[t.names.indexOf(name)]))
  return keyed(pick(names), pick(rest))
}

// ---------- indexing entry point ----------

// The meaning of `x[a;b]` and `x a` when x is data rather than a function.
export function indexInto(x: QValue, args: QValue[]): QValue {
  if (x.tag === 'keyed' && args[0].tag !== 'null') return indexKeyed(x, args)
  const [first, ...rest] = args
  let result: QValue
  if (first.tag === 'null') result = x // x[::] means everything
  else if (isListLike(x)) result = indexListLike(x, first)
  else if (x.tag === 'dict') result = indexDict(x, first)
  else if (isTable(x)) result = indexTable(x, first)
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
  xkey: { dyad: xkey },
}
