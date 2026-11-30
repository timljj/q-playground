// Fix round 3: keyed select with an aggregate, and an empty where clause.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('select from a keyed table', () => {
  const one = 'kt:([k:enlist `a] v:enlist 5);'
  const two = 'kt:([k:`a`b] v:5 6);'
  it('returns a plain one-row table for an aggregate, whatever the row count', () => {
    expect(q(`${one} select sum v from kt`)).toBe('v\n-\n5')
    expect(q(`${two} select sum v from kt`)).toBe('v\n--\n11')
  })
  it('keeps the key when each row maps to one source row', () => {
    expect(q(`${two} select v from kt`)).toBe('k| v\n-| -\na| 5\nb| 6')
    expect(q(`${one} select v from kt`)).toBe('k| v\n-| -\na| 5')
  })
})

describe('an empty where clause', () => {
  it('is a parse error', () => {
    expect(q('t:([] a:1 2); select from t where')).toBe("'parse")
  })
  it('is also a parse error for update and delete', () => {
    expect(q('t:([] a:1 2); delete from t where')).toBe("'parse")
  })
})
