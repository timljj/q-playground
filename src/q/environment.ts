import { QError } from './errors'
import { quoteTable, tradeTable } from './sampleData'
import type { QValue } from './values'

// A session holds the global variables that persist between runs of a script.
export interface Session {
  globals: Map<string, QValue>
}

// A scope is where names are looked up: the lambda's own locals (if any) first, then the session globals.
export interface Scope {
  session: Session
  locals: Map<string, QValue> | null // null at top level, where assignments are global
}

// A fresh session with the sample `trade` and `quote` tables already loaded.
export function createSession(): Session {
  return {
    globals: new Map<string, QValue>([
      ['trade', tradeTable()],
      ['quote', quoteTable()],
    ]),
  }
}

export const topLevelScope = (session: Session): Scope => ({ session, locals: null })

// The value of a variable, or undefined when it is not defined in this scope.
export function lookupVariable(scope: Scope, name: string): QValue | undefined {
  return scope.locals?.get(name) ?? scope.session.globals.get(name)
}

// The value of a variable; q reports an undefined name by the name itself ('x).
export function requireVariable(scope: Scope, name: string): QValue {
  const value = lookupVariable(scope, name)
  if (value === undefined) throw new QError(name)
  return value
}

// Assign inside a lambda creates a local; at top level it creates a global.
// `global` (the a::x form) sets the global, even inside a lambda, unless the name is an argument or an
// existing local of that lambda: then the local is set, as in q.
export function assignVariable(scope: Scope, name: string, value: QValue, global = false): void {
  const setsLocal = scope.locals !== null && (!global || scope.locals.has(name))
  if (scope.locals && setsLocal) scope.locals.set(name, value)
  else scope.session.globals.set(name, value)
}
