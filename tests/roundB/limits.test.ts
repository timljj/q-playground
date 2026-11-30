import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { check } from '../roundA/util'

describe('huge allocations give q errors, not a stack error', () => {
  check([
    ['til 10000000000', "'wsfull"],
    ['10000000000#1', "'wsfull"],
    ['(-10000000000)#1', "'wsfull"],
    ['10000000000?10', "'wsfull"],
    ['where 10000000000 1', "'wsfull"],
    ['0W#2', "'limit"],
    ['til 0W', "'limit"],
    ['count til 1000000', '1000000'],
    ['count 1000000#7', '1000000'],
    ['til -1', "'domain"],
  ])
  it('still reports runaway recursion as stack', () => {
    expect(q('f:{f x};f 1')).toBe("'stack")
  })
})
