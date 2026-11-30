import { QError } from './errors'
import type { Node } from './ast'
import type { Scope } from './environment'
import { isFunction, long, longs, syms, type QValue } from './values'

type SystemNode = Extract<Node, { kind: 'system' }>
// The evaluator is passed in (rather than imported) so the two modules do not depend on each other.
type Evaluate = (node: Node, scope: Scope) => QValue

// Run the expression of \t or \ts the requested number of times; return the elapsed whole milliseconds.
function timeExpression(arg: Node, repeat: number | undefined, scope: Scope, evaluate: Evaluate): number {
  const start = performance.now() // a high-resolution browser clock, in milliseconds
  for (let run = 0; run < (repeat ?? 1); run++) evaluate(arg, scope)
  return Math.round(performance.now() - start)
}

// \t expr gives the milliseconds; with no expression q shows its timer interval, which is always off (0) here.
function timer(node: SystemNode, scope: Scope, evaluate: Evaluate): QValue {
  return long(node.arg ? timeExpression(node.arg, node.repeat, scope, evaluate) : 0)
}

// \ts expr gives the milliseconds and the bytes used. A browser cannot measure memory, so the second figure is 0.
function timeAndSpace(node: SystemNode, scope: Scope, evaluate: Evaluate): QValue {
  if (!node.arg) throw new QError('parse')
  return longs([timeExpression(node.arg, node.repeat, scope, evaluate), 0])
}

// The names of the session variables that pass `keep`, sorted, as a symbol list.
function sortedNames(scope: Scope, keep: (value: QValue) => boolean): QValue {
  const names = [...scope.session.globals].filter(([, value]) => keep(value)).map(([name]) => name)
  return syms(names.sort())
}

export function runSystem(node: SystemNode, scope: Scope, evaluate: Evaluate): QValue {
  switch (node.name) {
    case 't':
      return timer(node, scope, evaluate)
    case 'ts':
      return timeAndSpace(node, scope, evaluate)
    case 'v':
      return sortedNames(scope, (value) => !isFunction(value)) // variables only: functions are listed by \f
    case 'a':
      return sortedNames(scope, (value) => value.tag === 'table') // plain tables only
    case 'l':
      throw new QError('nyi', 'a browser cannot load files, so \\l is not available')
    default:
      throw new QError('nyi')
  }
}
