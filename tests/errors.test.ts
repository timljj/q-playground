import { describe, it, expect } from 'vitest'
import { QError } from '../src/q/errors'

describe('QError', () => {
  it('is an Error carrying a q error code', () => {
    const e = new QError('type')
    expect(e).toBeInstanceOf(Error)
    expect(e.code).toBe('type')
  })
  it('formats as q prints it, with a leading quote', () => {
    expect(new QError('length').toString()).toBe("'length")
  })
  it('accepts an undefined variable name as the code', () => {
    expect(new QError('foo').toString()).toBe("'foo")
  })
})
