import { QError } from '../errors'
import type { ColumnSpec } from '../ast'
import { indexInto } from '../builtins/dictTable'
import { compareValues } from '../builtins/compare'
import { format } from '../format'
import type { Scope } from '../environment'
import { count, keyed, longs, table, toItems, type AtomValue, type QValue } from '../values'
import { evaluateColumns, resultNames, subset, type Evaluate, type RowSet } from './shared'

// The result of a by clause: the by columns' names and values, and the groups of rows.
export interface Grouping {
  names: string[] // one name per by column
  values: QValue[] // the by columns evaluated over the whole row set
  groups: number[][] // row positions per group, groups ordered by their key
}

// One by-column item as a comparable raw value: an atom's value, a string's text, or the printed form of anything else.
export function keyPart(item: QValue): AtomValue {
  if (item.tag === 'atom') return item.value
  if (item.tag === 'vector' && item.type === 'char') return item.items.join('') // a string key
  return format(item)
}

// A key part as unambiguous text: the type prefix keeps the number 1 apart from the text "1" (and BigInts from numbers).
const partText = (part: AtomValue): string => `${typeof part}:${String(part)}`

// Order two keys column by column, left column first.
function compareKeys(a: AtomValue[], b: AtomValue[]): number {
  for (let i = 0; i < a.length; i++) {
    const order = compareValues(a[i], b[i])
    if (order !== 0) return order
  }
  return 0
}

// Split the rows into groups that share the same by-values. q sorts the groups ascending by key.
export function groupRows(rows: RowSet, by: ColumnSpec[], scope: Scope, evaluate: Evaluate): Grouping {
  const names = resultNames(by, rows.table.names, false)
  const values = evaluateColumns(by, rows, scope, evaluate)
  const rowCount = rows.ids.length
  if (values.some((v) => v.tag !== 'vector' && v.tag !== 'list') || values.some((v) => count(v) !== rowCount)) {
    throw new QError('length')
  }

  // Convert every by column to its parts once (not once per row), then walk the rows a single time.
  // The Map is keyed by the key's text so rows with equal keys share a group.
  const columns = values.map((v) => toItems(v).map(keyPart))
  const found = new Map<string, { key: AtomValue[]; positions: number[] }>()
  for (let position = 0; position < rowCount; position++) {
    const key = columns.map((column) => column[position])
    const text = key.map(partText).join('') // a separator that cannot appear in a part's text
    const group = found.get(text) ?? { key, positions: [] }
    group.positions.push(position)
    found.set(text, group)
  }
  const ordered = [...found.values()].sort((a, b) => compareKeys(a.key, b.key))
  return { names, values, groups: ordered.map((group) => group.positions) }
}

// The by columns of the result: each by column's value at the first row of every group.
export function groupKeys(grouping: Grouping): QValue[] {
  const firstRows = longs(grouping.groups.map((positions) => positions[0]))
  return grouping.values.map((v) => indexInto(v, [firstRows]))
}

// Evaluate the column expressions once per group; result[c][g] is column c for group g.
export function evaluatePerGroup(
  specs: ColumnSpec[], rows: RowSet, grouping: Grouping, scope: Scope, evaluate: Evaluate,
): QValue[][] {
  const perGroup = grouping.groups.map((positions) => evaluateColumns(specs, subset(rows, positions), scope, evaluate))
  return specs.map((_, c) => perGroup.map((groupValues) => groupValues[c]))
}

// q refuses a result where a value column and a by column share a name.
export function rejectDuplicateNames(byNames: string[], valueNames: string[]): void {
  const clash = valueNames.find((name) => byNames.includes(name))
  if (clash !== undefined) throw new QError(`dup names for cols/groups ${clash}`)
}

// A keyed table: the by columns are the key, the given columns (one value per group) the values.
export function keyedByGroup(grouping: Grouping, valueNames: string[], valueCols: QValue[]): QValue {
  return keyed(table(grouping.names, groupKeys(grouping)), table(valueNames, valueCols))
}
