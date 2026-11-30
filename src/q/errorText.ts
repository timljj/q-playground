import { QError } from './errors'

// Whether a thrown value is the engine running out of call-stack space (runaway recursion).
// Chrome and Safari throw a RangeError saying "Maximum call stack size exceeded";
// Firefox throws an InternalError saying "too much recursion".
function isStackOverflow(e: unknown): boolean {
  if (!(e instanceof Error)) return false
  return /call stack size exceeded|too much recursion/i.test(e.message)
}

// The error text q would show for anything thrown while running a statement.
export function errorText(e: unknown): string {
  if (e instanceof QError) return e.detail ? `${e} (${e.detail})` : e.toString()
  if (isStackOverflow(e)) return "'stack"
  if (e instanceof RangeError) return "'limit" // e.g. an array or string that would be too long
  throw e // a genuine bug: do not hide it
}
