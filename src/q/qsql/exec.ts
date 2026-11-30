import { QError } from '../errors'
import { buildTable, tableRow } from '../builtins/dictTable'
import type { Scope } from '../environment'
import { count, dict, fromItems, list, syms, table, type QValue } from '../values'
import { evaluatePerGroup, groupKeys, groupRows, keyedByGroup, rejectDuplicateNames } from './grouping'
import { evaluateColumns, matchingRows, resultNames, type Evaluate, type QsqlNode, type RowSet } from './shared'

// `exec from t` with no columns gives the last row as a dictionary.
function lastRow(rows: RowSet): QValue {
  return tableRow(rows.table, count(rows.table) - 1)
}

// `exec ... by 0b` is the way to ask for a table: the columns come back as a table, as select would give.
const isTableFlag = (node: QsqlNode): boolean => {
  const [by] = node.by
  return node.by.length === 1 && by.expr.kind === 'literal' && by.expr.value.tag === 'atom' && by.expr.value.type === 'boolean'
}

// `exec sum v by g from t` is a dictionary from each group key to its result: a plain list of keys for an
// unnamed by column, otherwise a table of keys (table!list). Naming the column, or using several, gives a
// keyed table like select does (unconfirmed against real q).
function execGrouped(rows: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const grouping = groupRows(rows, node.by, scope, evaluate)
  const results = evaluatePerGroup(node.columns, rows, grouping, scope, evaluate).map(fromItems)
  const oneUnnamedColumn = node.columns.length === 1 && !node.columns[0].name
  if (oneUnnamedColumn && node.by.length === 1 && !node.by[0].name) return dict(groupKeys(grouping)[0], results[0])
  if (oneUnnamedColumn) return dict(table(grouping.names, groupKeys(grouping)), results[0])
  const valueNames = resultNames(node.columns, rows.table.names)
  rejectDuplicateNames(grouping.names, valueNames)
  return keyedByGroup(grouping, valueNames, results)
}

export function exec(all: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const rows = matchingRows(all, node.where, scope, evaluate)
  if (node.columns.length === 0) {
    if (node.by.length > 0) throw new QError('nyi') // exec by with no columns is outside the subset
    return lastRow(rows)
  }
  const values = (): QValue[] => evaluateColumns(node.columns, rows, scope, evaluate)
  const names = resultNames(node.columns, rows.table.names)
  if (isTableFlag(node)) return buildTable(names, values())
  if (node.by.length > 0) return execGrouped(rows, node, scope, evaluate)
  if (node.columns.length === 1 && !node.columns[0].name) return values()[0] // one unnamed column: a plain vector
  return dict(syms(names), list(values())) // named or several columns: a dictionary
}
