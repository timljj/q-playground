import type { AtomValue, QAtom, QValue } from '../values'
import { count, toItems } from '../values'
import { category } from './compare'

// Canonical text keys for values, so that a Map or Set can find equal values in one step instead of
// comparing against every earlier value (which makes grouping and distinct slow on big lists).

// A raw value as unambiguous text: strings are quoted (so "a,b" cannot be confused with two items),
// numbers and BigInts print as they are (NaN, the null, prints as "NaN"; -0 and 0 both print "0").
const rawText = (value: AtomValue): string => (typeof value === 'string' ? JSON.stringify(value) : String(value))

// A key that is equal for two atoms exactly when `atomsEqual` says they are: any numeric types compare by value.
export const atomKey = (a: QAtom): string => `${category(a.type)}:${rawText(a.value)}`

// A key that is equal for two values exactly when `matches(x, y)` (exact structural equality) says they are.
// Functions match only themselves, so each function object gets its own number.
const functionIds = new WeakMap<object, number>()
let functionsSeen = 0 // how many different functions have been numbered
export function structuralKey(v: QValue): string {
  switch (v.tag) {
    case 'atom':
      return `a${v.type}:${rawText(v.value)}` // the type is part of the key: 1 and 1f are different
    case 'vector':
      return `v${v.type}:${v.items.map(rawText).join(',')}`
    case 'list':
      return `l[${v.items.map(structuralKey).join(',')}]`
    case 'dict':
      return `d(${structuralKey(v.keys)};${structuralKey(v.values)})`
    case 'table':
      return `t(${v.names.join(',')};${v.cols.map(structuralKey).join(';')})`
    case 'keyed':
      return `k(${structuralKey(v.key)};${structuralKey(v.value)})`
    case 'null':
      return 'n'
    default:
      if (!functionIds.has(v)) functionIds.set(v, functionsSeen++)
      return `f${functionIds.get(v)}`
  }
}

// One key per row of the given columns (each row's cells joined), computed with a single pass over each column.
export function rowKeys(columns: QValue[]): string[] {
  const cells = columns.map((column) => toItems(column).map(structuralKey))
  const rows = columns.length === 0 ? 0 : count(columns[0])
  return Array.from({ length: rows }, (_, row) => cells.map((column) => column[row]).join('\u0001'))
}

// A fast "is this item in the pool?" test: the pool's keys go into a Set once, then each test is one lookup.
// Atoms are compared by value across numeric types, everything else structurally.
export function membershipTest(pool: QValue[]): (item: QValue) => boolean {
  const keyOf = (item: QValue): string => (item.tag === 'atom' ? atomKey(item) : structuralKey(item))
  const keys = new Set(pool.map(keyOf))
  return (item) => keys.has(keyOf(item))
}
