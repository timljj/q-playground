import { QError } from '../errors'
import { selectRows } from '../builtins/dictTable'
import type { Scope } from '../environment'
import { dict, fromItems, syms, table, toItems, type QDict, type QTable, type QValue } from '../values'
import { matchingRows, type Evaluate, type QsqlNode, type RowSet } from './shared'

// The column (or dictionary key) names listed after `delete`; the parser only lets bare names through.
function listedNames(node: QsqlNode): string[] {
  return node.columns.map((spec) => (spec.expr.kind === 'name' ? spec.expr.name : ''))
}

// `delete a,b from t` drops the named columns. A name that is not a column is ignored (unconfirmed).
function deleteColumns(t: QTable, names: string[]): QTable {
  const keep = t.names.map((_, i) => i).filter((i) => !names.includes(t.names[i]))
  return table(keep.map((i) => t.names[i]), keep.map((i) => t.cols[i]))
}

// `delete from t where ...` drops the matching rows; without a where clause it drops every row.
function deleteRows(all: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QTable {
  const doomed = new Set(node.where.length === 0 ? all.ids : matchingRows(all, node.where, scope, evaluate).ids)
  return selectRows(all.table, all.ids.filter((id) => !doomed.has(id)))
}

export function deleteFromTable(all: RowSet, node: QsqlNode, scope: Scope, evaluate: Evaluate): QTable {
  return node.columns.length > 0 ? deleteColumns(all.table, listedNames(node)) : deleteRows(all, node, scope, evaluate)
}

// `delete b from d` removes the entries of a dictionary with those keys.
export function deleteFromDict(d: QDict, node: QsqlNode): QValue {
  if (node.columns.length === 0 || d.keys.tag !== 'vector' || d.keys.type !== 'symbol') throw new QError('type')
  const names = listedNames(node)
  const keys = d.keys.items as string[]
  const values = toItems(d.values)
  const kept = keys.flatMap((key, i) => (names.includes(key) ? [] : [i]))
  return dict(syms(kept.map((i) => keys[i])), fromItems(kept.map((i) => values[i])))
}
