import { QError } from '../errors'
import type { ColumnSpec, Node } from '../ast'
import { selectRows, unkey } from '../builtins/dictTable'
import type { Scope } from '../environment'
import { count, keyed, longs, table, type QTable, type QValue } from '../values'

export type QsqlNode = Extract<Node, { kind: 'qsql' }>
// The evaluator is passed in (rather than imported) so the modules do not depend on each other.
export type Evaluate = (node: Node, scope: Scope) => QValue

// ---------- rows ----------

// A table together with the original row number of each of its rows.
// The numbers are what the virtual column `i` shows, even after a where clause removed rows.
export interface RowSet {
  table: QTable
  ids: number[]
}

// Every row of a table, numbered from 0.
export function allRows(table: QTable): RowSet {
  return { table, ids: Array.from({ length: count(table) }, (_, i) => i) }
}

// The rows at the given positions (positions inside this row set, not original row numbers).
export function subset(rows: RowSet, positions: number[]): RowSet {
  return { table: selectRows(rows.table, positions), ids: positions.map((p) => rows.ids[p]) }
}

// The scope used inside a q-SQL clause: every column is a variable, and `i` is the row number
// (a real column called `i` wins over the virtual one).
export function columnScope(scope: Scope, rows: RowSet): Scope {
  const locals = new Map(scope.locals ?? [])
  locals.set('i', longs(rows.ids))
  rows.table.names.forEach((name, i) => locals.set(name, rows.table.cols[i]))
  return { session: scope.session, locals }
}

// A table (or a keyed table seen as one plain table); anything else is a 'type error.
export function asTable(v: QValue): QTable {
  if (v.tag === 'table') return v
  if (v.tag === 'keyed') return unkey(v)
  throw new QError('type')
}

// A where clause as one true/false per row. A single boolean (where 0b) applies to every row.
function booleanMask(clause: QValue, rowCount: number): boolean[] {
  if (clause.tag === 'atom' && clause.type === 'boolean') return Array(rowCount).fill(clause.value === 1)
  if (clause.tag !== 'vector' || clause.type !== 'boolean') throw new QError('type')
  if (clause.items.length !== rowCount) throw new QError('length')
  return clause.items.map((item) => item === 1)
}

// Make a result keyed again, as its source table was (unconfirmed against real q: select, update and delete
// on a keyed table give a keyed table). The key columns are taken from `keySource` (rows of the same length
// as the result); every other column of the result becomes a value column. A result that cannot be keyed
// (a key column is missing, no value column is left, or the row counts differ) comes back as it is.
export function rekey(result: QTable, keyNames: string[], keySource: QTable = result): QValue {
  const hasKeys = keyNames.every((name) => keySource.names.includes(name))
  const valueNames = result.names.filter((name) => !keyNames.includes(name))
  if (keyNames.length === 0 || !hasKeys || valueNames.length === 0 || count(keySource) !== count(result)) return result
  const pick = (t: QTable, names: string[]): QTable => table(names, names.map((name) => t.cols[t.names.indexOf(name)]))
  return keyed(pick(keySource, keyNames), pick(result, valueNames))
}

// Apply the where clauses one after another; each one sees only the rows the earlier ones kept.
export function matchingRows(rows: RowSet, where: Node[], scope: Scope, evaluate: Evaluate): RowSet {
  let kept = rows
  for (const clause of where) {
    const mask = booleanMask(evaluate(clause, columnScope(scope, kept)), kept.ids.length)
    kept = subset(kept, mask.flatMap((keep, position) => (keep ? [position] : [])))
  }
  return kept
}

// Evaluate each column expression against the rows.
export function evaluateColumns(specs: ColumnSpec[], rows: RowSet, scope: Scope, evaluate: Evaluate): QValue[] {
  const inner = columnScope(scope, rows)
  return specs.map((spec) => evaluate(spec.expr, inner))
}

// ---------- naming ----------

// The table column that names an expression. With `onlyLeft` only the left-most term may name it
// (`c2+c3` is named c2, `2*c2` has no name); otherwise the first column mentioned anywhere counts.
function columnNameOf(node: Node, columns: string[], onlyLeft: boolean): string | undefined {
  const nameOf = (child: Node): string | undefined => columnNameOf(child, columns, onlyLeft)
  // The first name found among the children (all of them, or just the first one when onlyLeft).
  const firstOf = (children: (Node | null)[]): string | undefined => {
    const present = children.filter((child): child is Node => child !== null)
    return (onlyLeft ? present.slice(0, 1) : present).map(nameOf).find((name) => name !== undefined)
  }
  switch (node.kind) {
    case 'name':
      return columns.includes(node.name) ? node.name : undefined
    case 'field':
      return nameOf(node.target) === undefined ? undefined : node.field // `time.minute` is named minute
    case 'monad':
      return onlyLeft ? nameOf(node.arg) : firstOf([node.fn, node.arg]) // `max price` is named by price
    case 'dyad':
      return firstOf([node.left, node.fn, node.right])
    case 'apply':
      return firstOf(onlyLeft ? node.args : [node.fn, ...node.args])
    case 'adverb':
      return nameOf(node.verb)
    case 'list':
      return firstOf(node.items)
    case 'assign':
      return nameOf(node.value)
    default:
      return undefined
  }
}

// An explicit name wins; otherwise the name taken from the expression, otherwise `x`.
// Select columns use the left-most term only; by columns use the first column mentioned.
export const specName = (spec: ColumnSpec, columns: string[], onlyLeft = true): string =>
  spec.name ?? columnNameOf(spec.expr, columns, onlyLeft) ?? 'x'

// The result column names for a list of specs. A name that is already taken gets a
// numeric suffix (c1, c1 becomes c1 c11), as q does for derived names. Doing the same for
// repeated explicit names is unconfirmed against real q.
export function resultNames(specs: ColumnSpec[], columns: string[], onlyLeft = true): string[] {
  const names: string[] = []
  for (const spec of specs) {
    const base = specName(spec, columns, onlyLeft)
    let name = base
    for (let suffix = 1; names.includes(name); suffix++) name = `${base}${suffix}`
    names.push(name)
  }
  return names
}
