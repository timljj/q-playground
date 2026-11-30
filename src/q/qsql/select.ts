import { QError } from '../errors'
import { compareValues } from '../builtins/compare'
import { buildTable, indexInto } from '../builtins/dictTable'
import type { Scope } from '../environment'
import { fromItems, isAtom, long, toItems, type QValue } from '../values'
import { evaluatePerGroup, groupRows, keyPart, keyedByGroup, rejectDuplicateNames } from './grouping'
import {
  evaluateColumns, matchingRows, rekey, resultNames, subset,
  type Evaluate, type QsqlNode, type RowSet,
} from './shared'

// ---------- select[n] and select[n;<col] ----------

// The row positions kept by the limit expression's count: select[n] is the first n rows, select[-n] the
// last n, and select[m n] is n rows starting at row m.
function limitPositions(count: QValue, total: number): number[] {
  const all = Array.from({ length: total }, (_, i) => i)
  if (isAtom(count) && count.type === 'long') {
    const n = count.value as number
    return n >= 0 ? all.slice(0, n) : all.slice(Math.max(0, total + n))
  }
  if (count.tag === 'vector' && count.type === 'long') {
    if (count.items.length !== 2) throw new QError('length')
    const [start, length] = count.items as number[]
    return all.slice(start, start + length)
  }
  throw new QError('type')
}

// The rows in the order given by the limit's sort column (`<` ascending, `>` descending).
function orderedRows(rows: RowSet, limit: NonNullable<QsqlNode['limit']>, scope: Scope, evaluate: Evaluate): RowSet {
  if (!limit.order) return rows
  const [column] = evaluateColumns([{ expr: limit.order.column }], rows, scope, evaluate)
  if (column.tag !== 'vector') throw new QError('type')
  const keys = toItems(column).map(keyPart)
  const direction = limit.order.descending ? -1 : 1
  const positions = keys.map((_, i) => i).sort((a, b) => direction * compareValues(keys[a], keys[b]))
  return subset(rows, positions)
}

// Apply select[...] if there is one: order first, then keep the requested rows.
function applyLimit(rows: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): RowSet {
  if (!node.limit) return rows
  const ordered = orderedRows(rows, node.limit, scope, evaluate)
  if (!node.limit.count) return ordered // select[>price] sorts and keeps every row
  return subset(ordered, limitPositions(evaluate(node.limit.count, scope), ordered.ids.length))
}

// ---------- grouped select ----------

// `select by g from t` keeps the last row of each group for every other column.
function lastRowPerGroup(rows: RowSet, byNames: string[], groups: number[][]): { names: string[]; cols: QValue[] } {
  const names = rows.table.names.filter((name) => !byNames.includes(name))
  const cols = names.map((name) => {
    const column = rows.table.cols[rows.table.names.indexOf(name)]
    return fromItems(groups.map((positions) => indexInto(column, [long(positions[positions.length - 1])])))
  })
  return { names, cols }
}

function selectGrouped(rows: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const grouping = groupRows(rows, node.by, scope, evaluate)
  if (node.columns.length === 0) {
    const { names, cols } = lastRowPerGroup(rows, grouping.names, grouping.groups)
    return keyedByGroup(grouping, names, cols)
  }
  const valueNames = resultNames(node.columns, rows.table.names)
  rejectDuplicateNames(grouping.names, valueNames)
  const valueCols = evaluatePerGroup(node.columns, rows, grouping, scope, evaluate).map(fromItems)
  return keyedByGroup(grouping, valueNames, valueCols)
}

// ---------- entry point ----------

// `keyNames` are the key columns when the table is a keyed table (without `by`, the result stays keyed).
export function select(all: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate, keyNames: string[] = []): QValue {
  const rows = applyLimit(matchingRows(all, node.where, scope, evaluate), node, scope, evaluate)
  if (node.by.length > 0) return selectGrouped(rows, node, scope, evaluate)
  if (node.columns.length === 0) return rekey(rows.table, keyNames)
  const names = resultNames(node.columns, rows.table.names)
  const columns = evaluateColumns(node.columns, rows, scope, evaluate)
  const result = buildTable(names, columns)
  // An aggregate (a column that came out as one atom) collapses the rows, so they no longer match the source keys.
  return columns.some(isAtom) ? result : rekey(result, keyNames, rows.table)
}
