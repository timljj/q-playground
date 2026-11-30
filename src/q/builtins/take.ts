import { QError } from '../errors'
import { checkLength } from '../limits'
import {
  count, dict, fromItems, isAtom, isTable, list, longs, nullOf, syms, table, toItems, vec,
  type BuiltinTable, type QDict, type QTable, type QValue, type QVector,
} from '../values'
import { indexInto, selectRows } from './dictTable'

// The number inside a long atom; anything else is a type error.
function longValue(x: QValue): number {
  if (!isAtom(x) || x.type !== 'long') throw new QError('type')
  return x.value as number
}

// The positions n#y reads from a source of the given length: the first n (the last n when n is negative),
// cycling when n is more than the length.
function takePositions(wanted: number, length: number): number[] {
  const size = Math.abs(wanted)
  checkLength(size)
  const offset = wanted < 0 ? length - size : 0
  // Index with positive modulo so negative offsets wrap around correctly.
  return Array.from({ length: length === 0 ? 0 : size }, (_, i) => (((offset + i) % length) + length) % length)
}

// The names in a symbol atom or vector, or undefined for anything else.
const symbolNames = (x: QValue): string[] | undefined => {
  if (isAtom(x) && x.type === 'symbol') return [x.value as string]
  return x.tag === 'vector' && x.type === 'symbol' ? (x.items as string[]) : undefined
}

// Taking symbols from a table keeps only the named columns, as in `a`b#t.
function takeColumns(names: string[], t: QTable): QTable {
  const positions = names.map((name) => t.names.indexOf(name))
  if (positions.includes(-1)) throw new QError('type') // an unknown column
  return table(names, positions.map((p) => t.cols[p]))
}

// n#d keeps the first n entries of a dictionary (the last n when n is negative).
function takeEntries(wanted: number, d: QDict): QDict {
  const positions = longs(takePositions(wanted, count(d.keys)))
  return dict(indexInto(d.keys, [positions]), indexInto(d.values, [positions]))
}

// `a`b#d keeps the entries for the named keys; a key that is missing gets a null value.
function takeKeys(names: string[], d: QDict): QDict {
  return dict(syms(names), indexInto(d, [syms(names)]))
}

// The items of a list-like value to take from; an atom counts as a one-item list.
function sourceOf(y: QValue): QVector | { tag: 'list'; items: QValue[] } {
  const source = isAtom(y) ? vec(y.type, [y.value]) : y
  if (source.tag !== 'vector' && source.tag !== 'list') throw new QError('type')
  return source
}

// A row of the taken items: typed like the source when the source is a typed vector.
function rowOf(source: ReturnType<typeof sourceOf>, items: QValue[]): QValue {
  if (source.tag === 'vector') return vec(source.type, items.map((item) => (item as { value: number | string }).value))
  return items.length === 0 ? list([]) : fromItems(items)
}

// n#y for a list y: the first n items (the last n when negative), repeating the list when it is short.
function takeItems(wanted: number, y: QValue): QValue {
  const source = sourceOf(y)
  const items = toItems(source)
  return rowOf(source, takePositions(wanted, items.length).map((p) => items[p]))
}

// Cut `items` into rows of the given widths, in order and without repeating anything.
function cutRows(source: ReturnType<typeof sourceOf>, widths: number[]): QValue {
  const items = toItems(source)
  let start = 0
  return list(widths.map((width) => {
    const row = rowOf(source, items.slice(start, start + width))
    start += width
    return row
  }))
}

// The row widths of the two-item forms with a null: `0N m#y` makes rows of m (the last may be shorter) and
// `n 0N#y` makes n rows of equal width, the last one taking the leftover items.
function nullWidths(dims: number[], length: number): number[] {
  const [rows, width] = dims
  if (Number.isNaN(rows) && width > 0) {
    const widths = Array<number>(Math.floor(length / width)).fill(width)
    return length % width === 0 ? widths : [...widths, length % width]
  }
  if (Number.isNaN(width) && rows > 0) {
    const each = Math.floor(length / rows)
    return Array.from({ length: rows }, (_, i) => (i === rows - 1 ? length - each * (rows - 1) : each))
  }
  if (Number.isNaN(width) && rows === 0) return []
  throw new QError('domain')
}

// The dims x#y when x is a vector: a matrix (or higher-dimensional array) of nested lists, cycling through y.
function reshape(dims: number[], y: QValue): QValue {
  const source = sourceOf(y)
  const hasNull = dims.some(Number.isNaN)
  if (dims.length === 2 && hasNull) return cutRows(source, nullWidths(dims, count(source)))
  if (hasNull || dims.some((n) => n < 0)) throw new QError('domain')
  if (dims.length === 1) return takeItems(dims[0], y)
  dims.reduce((cells, n) => { // every level, not just the last, must fit under the length cap
    checkLength(cells * n)
    return cells * n
  }, 1)
  const items = toItems(source)
  let next = 0 // how many items have been used so far; cycling wraps it around with %
  const build = (rest: number[]): QValue => {
    if (rest.length > 1) return list(Array.from({ length: rest[0] }, () => build(rest.slice(1))))
    const row = Array.from({ length: rest[0] }, () => items[next++ % items.length] ?? nullOf('long'))
    return rowOf(source, row)
  }
  return build(dims)
}

// n#y takes the first n items (the last n when n is negative), cycling if y is short.
// For a table it takes rows, with symbols on the left it takes columns, for a dictionary entries,
// and with a vector of sizes on the left it reshapes into a matrix.
export function take(n: QValue, y: QValue): QValue {
  const names = symbolNames(n)
  if (names && isTable(y)) return takeColumns(names, y)
  if (names && y.tag === 'dict') return takeKeys(names, y)
  if (n.tag === 'vector' && n.type === 'long') return reshape(n.items as number[], y)
  const wanted = longValue(n)
  if (isTable(y)) return selectRows(y, takePositions(wanted, count(y)))
  if (y.tag === 'dict') return takeEntries(wanted, y)
  return takeItems(wanted, y)
}

export const takeBuiltins: BuiltinTable = {
  '#': { dyad: take },
}
