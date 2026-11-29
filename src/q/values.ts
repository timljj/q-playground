import type { Node } from './ast'

// The scalar types of the subset. Booleans are stored as 0/1 numbers.
export type QType = 'boolean' | 'long' | 'float' | 'char' | 'symbol' | 'date' | 'time' | 'timestamp'

// What one scalar can hold at runtime: numbers for numeric/temporal types,
// strings for char and symbol. Null longs/floats/temporals are NaN, null symbol is ''.
export type AtomValue = number | string

// QValue is a "discriminated union": every variant has a `tag` string, and
// checking `v.tag === 'atom'` lets TypeScript know which fields exist.
export type QAtom = { tag: 'atom'; type: QType; value: AtomValue }
export type QVector = { tag: 'vector'; type: QType; items: AtomValue[] } // all items share one type
export type QList = { tag: 'list'; items: QValue[] } // general (mixed) list
export type QDict = { tag: 'dict'; keys: QValue; values: QValue }
export type QTable = { tag: 'table'; names: string[]; cols: QValue[] } // cols[i] is the column named names[i]
export type QKeyed = { tag: 'keyed'; key: QTable; value: QTable }
// The generic null `::` (q type 101): "no value". It is what f[] passes to a function.
export type QNull = { tag: 'null' }
export type QLambda = { tag: 'lambda'; params: string[]; body: Node[]; source: string }
export type QBuiltin = { tag: 'builtin'; name: string }
export type QProjection = { tag: 'projection'; fn: QValue; args: (QValue | undefined)[] } // undefined = hole still to fill
export type QDerived = { tag: 'derived'; adverb: '/' | '\\'; fn: QValue } // e.g. +/ or {x+y}\

export type QValue =
  | QAtom | QVector | QList | QDict | QTable | QKeyed
  | QNull | QLambda | QBuiltin | QProjection | QDerived

// Calls any function value with arguments (undefined = a skipped argument).
// Builtins that need to call user functions (like `each`) receive one of these.
export type ApplyFn = (fn: QValue, args: (QValue | undefined)[]) => QValue

// How a built-in verb or keyword behaves with one argument (monad) or two (dyad).
export interface BuiltinDef {
  monad?: (x: QValue, apply: ApplyFn) => QValue
  dyad?: (x: QValue, y: QValue, apply: ApplyFn) => QValue
}
export type BuiltinTable = Record<string, BuiltinDef>

// ---------- atom constructors ----------
export const atom = (type: QType, value: AtomValue): QAtom => ({ tag: 'atom', type, value })
export const long = (n: number): QAtom => atom('long', n)
export const float = (n: number): QAtom => atom('float', n)
export const bool = (b: boolean | number): QAtom => atom('boolean', b ? 1 : 0)
export const sym = (s: string): QAtom => atom('symbol', s)
export const char = (c: string): QAtom => atom('char', c)
export const date = (days: number): QAtom => atom('date', days) // days since 2000.01.01
export const time = (ms: number): QAtom => atom('time', ms) // milliseconds since midnight
export const timestamp = (ms: number): QAtom => atom('timestamp', ms) // milliseconds since 2000.01.01

// The one generic-null value.
export const nil: QNull = { tag: 'null' }

// ---------- vector / list constructors ----------
export const vec = (type: QType, items: AtomValue[]): QVector => ({ tag: 'vector', type, items })
export const emptyVector = (type: QType): QVector => vec(type, [])
export const longs = (items: number[]): QVector => vec('long', items)
export const floats = (items: number[]): QVector => vec('float', items)
export const bools = (items: number[]): QVector => vec('boolean', items)
export const syms = (items: string[]): QVector => vec('symbol', items)
export const str = (s: string): QVector => vec('char', [...s]) // [...s] splits a string into characters
export const list = (items: QValue[]): QList => ({ tag: 'list', items })

// ---------- dict / table constructors ----------
export const dict = (keys: QValue, values: QValue): QDict => ({ tag: 'dict', keys, values })
export const table = (names: string[], cols: QValue[]): QTable => ({ tag: 'table', names, cols })
export const keyed = (key: QTable, value: QTable): QKeyed => ({ tag: 'keyed', key, value })

// ---------- type guards ----------
// A "type guard" is a function whose return type `v is X` tells TypeScript
// that when it returns true, the argument can be treated as an X.
export const isAtom = (v: QValue): v is QAtom => v.tag === 'atom'
export const isVector = (v: QValue): v is QVector => v.tag === 'vector'
export const isList = (v: QValue): v is QList => v.tag === 'list'
export const isTable = (v: QValue): v is QTable => v.tag === 'table'
export const isKeyed = (v: QValue): v is QKeyed => v.tag === 'keyed'
export const isFunction = (v: QValue): boolean =>
  v.tag === 'lambda' || v.tag === 'builtin' || v.tag === 'projection' || v.tag === 'derived'

// ---------- shape helpers ----------
export function count(v: QValue): number {
  switch (v.tag) {
    case 'vector':
    case 'list':
      return v.items.length
    case 'dict':
      return count(v.keys)
    case 'table':
      return v.cols.length === 0 ? 0 : count(v.cols[0])
    case 'keyed':
      return count(v.key)
    default:
      return 1 // atoms and functions count as one thing
  }
}

// The items of a list-like value as separate QValues (vector items become atoms).
export function toItems(v: QValue): QValue[] {
  if (v.tag === 'vector') return v.items.map((value) => atom(v.type, value))
  if (v.tag === 'list') return v.items
  if (v.tag === 'dict') return toItems(v.values)
  return [v] // an atom is a one-item "list" of itself
}

// Build the tightest value from items: a typed vector when every item is an
// atom of the same type (as q does for `(1;2;3)`), otherwise a general list.
export function fromItems(items: QValue[]): QValue {
  const first = items[0]
  if (first && first.tag === 'atom') {
    const type = first.type
    const sameType = items.every((item) => item.tag === 'atom' && item.type === type)
    // The `as QAtom[]` cast is safe because `every` just proved each item is an atom.
    if (sameType) return vec(type, (items as QAtom[]).map((a) => a.value))
  }
  return list(items)
}

// Join two list-like values (or atoms) end to end, as the , verb does.
export function concat(x: QValue, y: QValue): QValue {
  const items = [...toItems(x), ...toItems(y)]
  if (items.length === 0) return x.tag === 'vector' ? x : y // keep the type of an empty typed vector
  return fromItems(items)
}

// The null value of each type (used for out-of-range indexing and empty aggregates).
export function nullOf(type: QType): QAtom {
  if (type === 'symbol') return sym('')
  if (type === 'char') return char(' ')
  if (type === 'boolean') return bool(false)
  return atom(type, NaN)
}
