// Third-round verification tests for the generic null ::. Each fails today.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe(':: as the argument of a keyword', () => {
  // The parser treats "name :" as the start of an assignment, so in `count ::` it reads
  // `count:` (assign to count) followed by a lone ":" and reports 'parse.
  // In q, `::` is one token when its two colons touch, so `count ::` is count applied to ::,
  // and the count of an atom (:: is one) is 1. Only `a::5` (no space) is a global assignment.
  it('counts :: as one item', () => {
    expect(q('count ::')).toBe('1') // today: 'parse
  })

  it('passes :: to a named lambda written with a space', () => {
    expect(q('f:{count x};f ::')).toBe('1') // today: 'parse
  })
})

describe(':: inside a dictionary', () => {
  // On its own :: prints nothing, but as an item inside a container q shows it as ::,
  // just as the general-list display already does: (1;::) prints 1 then ::.
  it('shows a :: value as ::', () => {
    expect(q('`a`b!(::;1)')).toBe('a| ::\nb| 1') // today: "a| \nb| 1"
  })
})
