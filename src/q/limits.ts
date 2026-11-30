import { QError } from './errors'

// The longest list the playground will build. Real q is limited by memory (and by 2^40 items), but a browser tab
// runs out of memory much earlier, so we stop at 20 million items instead of crashing the page.
export const MAX_LIST_LENGTH = 20_000_000

// Throw the q error a list of `length` items deserves: 'limit for an infinite length (q's own hard limit),
// 'wsfull ("workspace full": out of memory) for anything else that is too large to build here.
export function checkLength(length: number): void {
  if (length === Infinity) throw new QError('limit')
  if (length > MAX_LIST_LENGTH) throw new QError('wsfull')
}
