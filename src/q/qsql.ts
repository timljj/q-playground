import { QError } from './errors'
import type { ColumnSpec, Node } from './ast'
import { buildTable, indexInto, selectRows, unkey } from './builtins/dictTable'
import { compareValues } from './builtins/compare'
import { format } from './format'
import { requireVariable, type Scope } from './environment'
import {
  atom, count, dict, fromItems, isAtom, keyed, list, long, longs, nullOf, syms, table, toItems,
  type AtomValue, type QTable, type QValue,
} from './values'

type QsqlNode = Extract<Node, { kind: 'qsql' }>
// The evaluator is passed in (rather than imported) so the two modules do not depend on each other.
type Evaluate = (node: Node, scope: Scope) => QValue

// The scope used inside a q-SQL clause: every column of `t` is available as a variable.
function columnScope(scope: Scope, t: QTable): Scope {
  const locals = new Map(scope.locals ?? [])
  t.names.forEach((name, i) => locals.set(name, t.cols[i]))
  return { session: scope.session, locals }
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
const specName = (spec: ColumnSpec, columns: string[], onlyLeft = true): string =>
  spec.name ?? columnNameOf(spec.expr, columns, onlyLeft) ?? 'x'

// The result column names for a list of specs. A derived name that is already taken gets a
// numeric suffix (c1, c1 becomes c1 c11), as q does.
function resultNames(specs: ColumnSpec[], columns: string[], onlyLeft = true): string[] {
  const names: string[] = []
  for (const spec of specs) {
    const base = specName(spec, columns, onlyLeft)
    let name = base
    for (let suffix = 1; spec.name === undefined && names.includes(name); suffix++) name = `${base}${suffix}`
    names.push(name)
  }
  return names
}

// ---------- shared steps ----------

function asTable(v: QValue): QTable {
  if (v.tag === 'table') return v
  if (v.tag === 'keyed') return unkey(v)
  throw new QError('type')
}

// Apply the where clauses one after another; returns the surviving row numbers.
function matchingRows(t: QTable, where: Node[], scope: Scope, evaluate: Evaluate): number[] {
  let rows = Array.from({ length: count(t) }, (_, i) => i)
  for (const clause of where) {
    const mask = evaluate(clause, columnScope(scope, selectRows(t, rows)))
    if (mask.tag !== 'vector' || mask.type !== 'boolean') throw new QError('type')
    if (mask.items.length !== rows.length) throw new QError('length')
    rows = rows.filter((_, i) => mask.items[i] === 1)
  }
  return rows
}

// Evaluate each column expression against the rows of `t`.
function evaluateColumns(specs: ColumnSpec[], t: QTable, scope: Scope, evaluate: Evaluate): QValue[] {
  const inner = columnScope(scope, t)
  return specs.map((spec) => evaluate(spec.expr, inner))
}

// ---------- select ----------

// The rows that share one by-key (one value per by column).
interface KeyGroup {
  key: AtomValue[]
  rows: number[]
}

// One by-column item as a comparable raw value: an atom's value, a string's text, or the printed form of anything else.
function keyPart(item: QValue): AtomValue {
  if (item.tag === 'atom') return item.value
  if (item.tag === 'vector' && item.type === 'char') return item.items.join('') // a string key
  return format(item)
}

// Order two keys column by column, left column first.
function compareKeys(a: AtomValue[], b: AtomValue[]): number {
  for (let i = 0; i < a.length; i++) {
    const order = compareValues(a[i], b[i])
    if (order !== 0) return order
  }
  return 0
}

function selectGrouped(t: QTable, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const byNames = resultNames(node.by, t.names, false)
  const byValues = evaluateColumns(node.by, t, scope, evaluate)
  if (byValues.some((v) => v.tag !== 'vector' && v.tag !== 'list') || byValues.some((v) => count(v) !== count(t))) {
    throw new QError('length')
  }

  // Group row numbers by their key values. The Map is keyed by the key's text so equal keys share a group.
  const groups = new Map<string, KeyGroup>()
  for (let row = 0; row < count(t); row++) {
    const key = byValues.map((v) => keyPart(toItems(v)[row]))
    const group = groups.get(JSON.stringify(key)) ?? { key, rows: [] }
    group.rows.push(row)
    groups.set(JSON.stringify(key), group)
  }
  // q sorts a by-result ascending by its key, left key column first.
  const groupRows = [...groups.values()].sort((a, b) => compareKeys(a.key, b.key)).map((group) => group.rows)

  const valueNames = node.columns.length === 0
    ? t.names.filter((name) => !byNames.includes(name))
    : resultNames(node.columns, t.names)
  const valueCols = valueNames.map((_, c) =>
    fromItems(groupRows.map((rows) => groupResult(t, rows, node, c, scope, evaluate))),
  )
  const firstRows = longs(groupRows.map((rows) => rows[0]))
  const keyCols = byValues.map((v) => indexInto(v, [firstRows]))
  return keyed(table(byNames, keyCols), table(valueNames, valueCols))
}

// The value of output column `c` for one group of rows.
function groupResult(t: QTable, rows: number[], node: QsqlNode, c: number, scope: Scope, evaluate: Evaluate): QValue {
  if (node.columns.length === 0) {
    // `select by sym from t` keeps the last row of each group for every other column.
    const name = t.names.filter((n) => !node.by.some((spec) => specName(spec, t.names, false) === n))[c]
    return indexInto(t.cols[t.names.indexOf(name)], [long(rows[rows.length - 1])])
  }
  return evaluateColumns([node.columns[c]], selectRows(t, rows), scope, evaluate)[0]
}

function select(t: QTable, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const filtered = node.where.length === 0 ? t : selectRows(t, matchingRows(t, node.where, scope, evaluate))
  if (node.by.length > 0) return selectGrouped(filtered, node, scope, evaluate)
  if (node.columns.length === 0) return filtered
  const names = resultNames(node.columns, t.names)
  return buildTable(names, evaluateColumns(node.columns, filtered, scope, evaluate))
}

// ---------- exec ----------

function exec(t: QTable, node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  if (node.by.length > 0 || node.columns.length === 0) throw new QError('nyi')
  const filtered = selectRows(t, matchingRows(t, node.where, scope, evaluate))
  const values = evaluateColumns(node.columns, filtered, scope, evaluate)
  if (values.length === 1) return values[0] // a single column comes back as a plain vector
  return dict(syms(resultNames(node.columns, t.names)), list(values))
}

// ---------- update ----------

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

function update(t: QTable, node: QsqlNode, scope: Scope, evaluate: Evaluate): QTable {
  if (node.by.length > 0) throw new QError('nyi')
  if (node.columns.length === 0) throw new QError('parse')
  const rows = matchingRows(t, node.where, scope, evaluate)
  const values = evaluateColumns(node.columns, selectRows(t, rows), scope, evaluate)
  return node.columns.reduce(
    (result, spec, i) => setColumn(result, specName(spec, t.names), rows, values[i]),
    t,
  )
}

// ---------- entry point ----------

// Run a select / exec / update expression. A symbol as the table names a session variable.
export function runQsql(node: QsqlNode, scope: Scope, evaluate: Evaluate): QValue {
  const source = evaluate(node.table, scope)
  const variableName = isAtom(source) && source.type === 'symbol' ? (source.value as string) : undefined
  const t = asTable(variableName === undefined ? source : requireVariable(scope, variableName))

  if (node.op === 'select') return select(t, node, scope, evaluate)
  if (node.op === 'exec') return exec(t, node, scope, evaluate)

  const updated = update(t, node, scope, evaluate)
  if (variableName === undefined) return updated
  scope.session.globals.set(variableName, updated) // `update ... from `t` changes t itself
  return atom('symbol', variableName)
}
