import { createSession, runScript, type QValue } from '../../src/q'

// Runs one q expression in a fresh session and returns its value (throws if it errored).
export function valueOf(src: string): QValue {
  const [result] = runScript(src, createSession())
  if (result?.kind !== 'value' || !result.value) throw new Error(`no value for ${src}: ${result?.error}`)
  return result.value
}
