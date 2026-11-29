import { QError } from './errors'
import { createSession, topLevelScope, type Session } from './environment'
import { evaluate } from './evaluator'
import { parseProgram } from './parser'
import type { QValue } from './values'

// ---------- public API of the q interpreter ----------
export { createSession, type Session }
export { format } from './format'
export { QError } from './errors'
export {
  isTable, isKeyed, isAtom, isVector, isList, count, toItems,
  type QValue, type QAtom, type QVector, type QList, type QDict, type QTable, type QKeyed, type QType,
} from './values'

// The outcome of one statement of a script.
export type RunResult = {
  source: string // the statement's text
  line: number // 1-based line where it starts
  kind: 'value' | 'error' | 'silent' // silent: assignments and statements ending in `;`
  value?: QValue
  error?: string // e.g. "'type"
}

// The error text for anything thrown while running a statement.
function errorText(e: unknown): string {
  if (e instanceof QError) return e.toString()
  if (e instanceof RangeError) return "'stack" // JavaScript ran out of call-stack space (runaway recursion)
  throw e // a genuine bug: do not hide it
}

// Run every statement of `src` in `session`, stopping at the first error.
export function runScript(src: string, session: Session): RunResult[] {
  const results: RunResult[] = []
  for (const statement of parseProgram(src)) {
    const { source, line } = statement
    try {
      const node = statement.parse()
      const value = evaluate(node, topLevelScope(session))
      // assignments, statements ending in ; and a :: result print nothing
      const silent = statement.silent || node.kind === 'assign' || value.tag === 'null'
      results.push(silent ? { source, line, kind: 'silent' } : { source, line, kind: 'value', value })
    } catch (e) {
      results.push({ source, line, kind: 'error', error: errorText(e) })
      break
    }
  }
  return results
}
