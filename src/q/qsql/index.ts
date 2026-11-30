import { requireVariable, type Scope } from '../environment'
import { atom, isAtom, type QValue } from '../values'
import { deleteFromDict, deleteFromTable } from './delete'
import { exec } from './exec'
import { select } from './select'
import { allRows, asTable, rekey, type Evaluate, type QsqlNode } from './shared'
import { update } from './update'

// Run a select / exec / update / delete expression. A symbol as the table names a session variable;
// update and delete then change that variable itself and return its name.
export function runQsql(node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const source = evaluate(node.table, scope)
  const variableName = isAtom(source) && source.type === 'symbol' ? (source.value as string) : undefined
  const target = variableName === undefined ? source : requireVariable(scope, variableName)

  const keyNames = target.tag === 'keyed' ? target.key.names : [] // a keyed table stays keyed
  if (node.op === 'select') return select(allRows(asTable(target)), node, scope, evaluate, keyNames)
  if (node.op === 'exec') return exec(allRows(asTable(target)), node, scope, evaluate)

  const changed = node.op === 'delete' && target.tag === 'dict'
    ? deleteFromDict(target, node)
    : changeTable(allRows(asTable(target)), node, scope, evaluate, keyNames)
  if (variableName === undefined) return changed
  scope.session.globals.set(variableName, changed) // `update ... from `t` changes t itself
  return atom('symbol', variableName)
}

// update or delete on a table: the new table.
function changeTable(
  rows: ReturnType<typeof allRows>, node: QsqlNode, scope: Scope, evaluate: Evaluate, keyNames: string[],
): QValue {
  const changed = node.op === 'update' ? update(rows, node, scope, evaluate) : deleteFromTable(rows, node, scope, evaluate)
  return rekey(changed, keyNames)
}
