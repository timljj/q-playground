import { createSession, runScript, format, type Session } from '../src/q'

// Run a script and return what the q console would show for its last result:
// the formatted value, the error string such as "'type", or '' for silent results.
export function q(src: string, session: Session = createSession()): string {
  const results = runScript(src, session)
  const last = results[results.length - 1]
  if (!last) return ''
  if (last.kind === 'error') return last.error ?? ''
  if (last.kind === 'silent' || !last.value) return ''
  return format(last.value)
}
