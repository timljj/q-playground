import { QError } from '../errors'
import type { Scope } from '../environment'
import {
  count, fromItems, isAtom, list, nullOf, table, toItems, type QTable, type QValue,
} from '../values'
import { groupRows } from './grouping'
import {
  evaluateColumns, matchingRows, specName, subset,
  type Evaluate, type QsqlNode, type RowSet,
} from './shared'

// Return a copy of `t` where column `name` has `value` at the given rows (a new column is null elsewhere).
function setColumn(t: QTable, name: string, rows: number[], value: QValue): QTable {
  const newItems = isAtom(value) ? rows.map(() => value) : toItems(value)
  if (newItems.length !== rows.length) throw new QError('length')
  const position = t.names.indexOf(name)
  const nullItem: QValue = value.tag === 'atom' || value.tag === 'vector' ? nullOf(value.type) : list([])
  const items = position >= 0 ? [...toItems(t.cols[position])] : Array<QValue>(count(t)).fill(nullItem)
  rows.forEach((row, k) => {
    items[row] = newItems[k]
  })
  const column = fromItems(items)
  if (position < 0) return table([...t.names, name], [...t.cols, column])
  return table(t.names, t.cols.map((old, i) => (i === position ? column : old)))
}

// The groups of matching rows to evaluate over: one group per by-key, or all rows as one group.
// With no rows at all there is still one (empty) group, so that a new column gets created.
function rowGroups(rows: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): number[][] {
  const everyRow = [rows.ids.map((_, position) => position)]
  if (node.by.length === 0 || rows.ids.length === 0) return everyRow
  return groupRows(rows, node.by, scope, evaluate).groups
}

export function update(all: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QTable {
  if (node.columns.length === 0) throw new QError('parse')
  const rows = matchingRows(all, node.where, scope, evaluate)
  const groups = rowGroups(rows, node, scope, evaluate)
  // Every group's values are worked out from the original table before any column is changed.
  const perGroup = groups.map((positions) => evaluateColumns(node.columns, subset(rows, positions), scope, evaluate))
  const names = node.columns.map((spec) => specName(spec, all.table.names))
  return node.columns.reduce(
    (result, _, c) => groups.reduce(
      (updated, positions, g) => setColumn(updated, names[c], positions.map((p) => rows.ids[p]), perGroup[g][c]),
      result,
    ),
    all.table,
  )
}
