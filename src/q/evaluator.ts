import { QError } from './errors'
import type { Node } from './ast'
import { amendAt, amendWithFunction } from './builtins/amend'
import { identityOf } from './builtins/adverbs'
import { buildTable, indexInto } from './builtins/dictTable'
import { callDerived, each } from './builtins/iterators'
import { baseBuiltins } from './builtins/registry'
import { assignVariable, lookupVariable, requireVariable, type Scope, type Session } from './environment'
import { isUnsupportedKeyword } from './keywords'
import { isTruthy } from './truth'
import { runQsql } from './qsql'
import { runSystem } from './system'
import { temporalField } from './builtins/field'
import type { FieldName } from './temporal/fields'
import {
  fromItems, isFunction, keyed, nil, table,
  type ApplyFn, type BuiltinTable, type QBuiltin, type QLambda, type QValue,
} from './values'

// The full built-in table: the base verbs plus `each` and `peach` (same result; there is only one thread here).
const builtins: BuiltinTable = {
  ...baseBuiltins,
  each: { dyad: (fn, x, apply) => each(fn, x, apply) },
  peach: { dyad: (fn, x, apply) => each(fn, x, apply) },
}

// A call's arguments; `undefined` marks a skipped one, as in f[1;].
type Args = (QValue | undefined)[]
const isComplete = (args: Args): args is QValue[] => args.every((a) => a !== undefined)

const builtinValue = (name: string): QBuiltin => ({ tag: 'builtin', name })

// What f[] passes to a one-parameter function: the generic null ::, as in q.
const NO_ARGUMENT: QValue = nil

// ---------- calling functions ----------

// Call any function value (lambda, built-in, projection or derived verb like +/).
export function callFunction(fn: QValue, args: Args, session: Session): QValue {
  const apply: ApplyFn = (f, a) => callFunction(f, a, session) // lets builtins call back into us
  switch (fn.tag) {
    case 'lambda':
      return callLambda(fn, args, session)
    case 'builtin':
      return callBuiltin(fn, args, apply, session)
    case 'projection':
      return callFunction(fn.fn, fillHoles(fn.args, args), session)
    case 'derived':
      return callDerived(fn.adverb, fn.fn, args, apply)
    case 'null':
      return callIdentity(args) // :: used as a function is the identity
    default:
      throw new QError('type') // data cannot be called
  }
}

// ::[x] gives x back (::[x;y] and ::[] are rank errors).
function callIdentity(args: Args): QValue {
  if (args.length !== 1 || args[0] === undefined) throw new QError('rank')
  return args[0]
}

// Supply new arguments to the empty slots of a projection, in order.
function fillHoles(slots: Args, supplied: Args): Args {
  const queue = [...supplied]
  const filled = slots.map((slot) => (slot === undefined ? queue.shift() : slot))
  if (queue.length > 0) throw new QError('rank') // more arguments than empty slots
  return filled
}

function callLambda(fn: QLambda, suppliedArgs: Args, session: Session): QValue {
  // f[] runs the function (it does not make a projection), passing :: for its one parameter.
  const args = suppliedArgs.length === 0 && fn.params.length === 1 ? [NO_ARGUMENT] : suppliedArgs
  if (args.length > fn.params.length) throw new QError('rank')
  if (args.length < fn.params.length || !isComplete(args)) {
    // Missing arguments make a projection: a function waiting for the rest.
    const padded = [...args, ...Array<undefined>(fn.params.length - args.length).fill(undefined)]
    return { tag: 'projection', fn, args: padded }
  }
  // Lambdas get their own locals; they see globals but not the caller's locals.
  const locals = new Map(fn.params.map((param, i) => [param, args[i]] as [string, QValue]))
  const scope: Scope = { session, locals }
  let result: QValue = nil // an empty body {} returns ::
  for (const statement of fn.body) result = evaluate(statement, scope)
  return result
}

function callBuiltin(fn: QBuiltin, args: Args, apply: ApplyFn, session: Session): QValue {
  const def = builtins[fn.name]
  if (args.length === 0) throw new QError('nyi')
  if (args.length > 2) return callVariadic(def, args, apply)
  if (!isComplete(args)) {
    if (!def.dyad) throw new QError('rank')
    return { tag: 'projection', fn, args } // e.g. +[1;] waits for its right argument
  }
  if (args.length === 1) {
    if (def.monad) return def.monad(args[0], apply, session)
    if (def.dyad) return { tag: 'projection', fn, args: [args[0], undefined] } // +[1] waits for a second argument
  }
  if (args.length === 2 && def.dyad) return def.dyad(args[0], args[1], apply, session)
  throw new QError('rank') // e.g. til[1;2]
}

// Three or more arguments, as in @[x;i;f]: only builtins that define a variadic form accept them.
function callVariadic(def: BuiltinTable[string], args: Args, apply: ApplyFn): QValue {
  if (!def.variadic) throw new QError('rank')
  if (!isComplete(args)) throw new QError('nyi')
  return def.variadic(args, apply)
}

// ---------- evaluating nodes ----------

// Evaluate nodes right to left (q's order), returning results in the original order.
function evaluateReversed(nodes: (Node | null)[], scope: Scope): Args {
  const results: Args = Array(nodes.length).fill(undefined)
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i]
    results[i] = node === null ? undefined : evaluate(node, scope)
  }
  return results
}

function lookupName(name: string, scope: Scope): QValue {
  const variable = lookupVariable(scope, name)
  if (variable !== undefined) return variable
  if (Object.hasOwn(builtins, name)) return builtinValue(name) // Object.hasOwn avoids inherited names like "toString"
  if (isUnsupportedKeyword(name)) throw new QError('nyi') // a real q word we do not implement
  return requireVariable(scope, name) // throws the 'name error
}

// A verb used on its own with one argument, such as -x. Dyad-only verbs (like *) are not allowed here.
function callMonadic(fn: QValue, arg: QValue, session: Session): QValue {
  if (fn.tag === 'builtin' && !builtins[fn.name].monad) throw new QError('nyi')
  return callFunction(fn, [arg], session)
}

function evaluateTableLiteral(node: Extract<Node, { kind: 'tableLiteral' }>, scope: Scope): QValue {
  const specs = [...node.keys, ...node.cols]
  const full = buildTable(
    specs.map((spec) => spec.name as string), // table literal columns always have names
    specs.map((spec) => evaluate(spec.expr, scope)),
  )
  if (node.keys.length === 0) return full
  const split = node.keys.length
  return keyed(
    table(full.names.slice(0, split), full.cols.slice(0, split)),
    table(full.names.slice(split), full.cols.slice(split)),
  )
}

// The operators that have an identity element to start from (see identityOf in builtins/adverbs.ts).
const OPERATORS_WITH_IDENTITY = ['+', '-', '*', ',']

// The old value of a name for a compound assignment; an undefined name starts from the identity of the operator.
function currentValueOrIdentity(name: string, op: Node, scope: Scope): QValue {
  const current = lookupVariable(scope, name)
  if (current !== undefined) return current
  const operator = evaluate(op, scope)
  return operator.tag === 'builtin' && OPERATORS_WITH_IDENTITY.includes(operator.name) ? identityOf(operator) : requireVariable(scope, name)
}

// a:v  a::v  a+:v — the compound form applies the operator to the old value first.
function evaluateAssign(node: Extract<Node, { kind: 'assign' }>, scope: Scope): QValue {
  const right = evaluate(node.value, scope)
  const value = node.op
    ? callFunction(evaluate(node.op, scope), [currentValueOrIdentity(node.name, node.op, scope), right], scope.session)
    : right
  assignVariable(scope, node.name, value, node.global)
  return value
}

// a[i]:v  a[i;j]:v  a[i]+:v — store into part of a variable.
function evaluateIndexAssign(node: Extract<Node, { kind: 'assignIndex' }>, scope: Scope): QValue {
  const right = evaluate(node.value, scope)
  const target = requireVariable(scope, node.name) // an undefined name is the 'name error
  const path = evaluateReversed(node.index, scope)
  if (!isComplete(path)) throw new QError('nyi') // a[;0]:v (a skipped index) is not supported
  const updated = node.op
    ? amendWithFunction(target, path, evaluate(node.op, scope), right, (f, a) => callFunction(f, a, scope.session))
    : amendAt(target, path, right)
  assignVariable(scope, node.name, updated)
  return node.op ? indexInto(updated, path) : right
}

// $[c1;t1;c2;t2;...;else]: test left to right and evaluate only the branch that is chosen.
// With an even number of arguments and no test true, the result is the generic null.
function evaluateCond(args: Node[], scope: Scope): QValue {
  for (let i = 0; i + 1 < args.length; i += 2) {
    if (isTruthy(evaluate(args[i], scope))) return evaluate(args[i + 1], scope)
  }
  const hasElse = args.length % 2 === 1
  return hasElse ? evaluate(args[args.length - 1], scope) : nil
}

export function evaluate(node: Node, scope: Scope): QValue {
  switch (node.kind) {
    case 'cond':
      return evaluateCond(node.args, scope)
    case 'literal':
      return node.value
    case 'name':
      return lookupName(node.name, scope)
    case 'verb':
      return builtinValue(node.op)
    case 'adverb':
      return { tag: 'derived', adverb: node.adverb, fn: evaluate(node.verb, scope) }
    case 'monad': {
      const arg = evaluate(node.arg, scope)
      return callMonadic(evaluate(node.fn, scope), arg, scope.session)
    }
    case 'dyad': {
      const right = evaluate(node.right, scope)
      const left = evaluate(node.left, scope)
      return callFunction(evaluate(node.fn, scope), [left, right], scope.session)
    }
    case 'apply': {
      const args = evaluateReversed(node.args, scope)
      const target = evaluate(node.fn, scope)
      if (isFunction(target) || target.tag === 'null') return callFunction(target, args, scope.session)
      if (args.length === 0 || !isComplete(args)) throw new QError('nyi')
      return indexInto(target, args) // data followed by an index: x 0, d`a, x[1;2]
    }
    case 'assign':
      return evaluateAssign(node, scope)
    case 'assignIndex':
      return evaluateIndexAssign(node, scope)
    case 'list':
      return fromItems(evaluateReversed(node.items, scope) as QValue[])
    case 'lambda':
      return { tag: 'lambda', params: node.params, body: node.body, source: node.source }
    case 'tableLiteral':
      return evaluateTableLiteral(node, scope)
    case 'field':
      return temporalField(node.field as FieldName, evaluate(node.target, scope))
    case 'system':
      return runSystem(node, scope, evaluate)
    case 'qsql':
      return runQsql(node, scope, evaluate)
  }
}
