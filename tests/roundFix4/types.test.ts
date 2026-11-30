// Fix round 4: empty-vector result types match the non-empty ones, and bad pairs raise the same error.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('empty-vector result types', () => {
  it('div of empty shorts is an int vector', () => {
    expect(q('type (0#1h) div 2h')).toBe(q('type (1#1h) div 2h'))
    expect(q('type (0#1h) div 2h')).toBe('6h')
  })
  it('neg and abs of empty booleans are int vectors', () => {
    expect(q('type neg 0#1b')).toBe('6h')
    expect(q('type abs 0#1b')).toBe('6h')
  })
  it('neg of an empty short vector stays short', () => {
    expect(q('type neg 0#1h')).toBe('5h')
  })
  it('neg of an empty date vector stays a date vector', () => {
    expect(q('type neg 0#2000.01.01')).toBe(q('type neg 1#2000.01.01'))
  })
  it('add of empty shorts is an int vector', () => {
    expect(q('type (0#1h)+0#2h')).toBe('6h')
  })
})

describe('empty-vector operations on invalid pairs raise the non-empty error', () => {
  it('symbol plus an empty long vector', () => {
    expect(q('`a+til 0')).toBe("'type")
  })
  it('empty symbol vector plus long', () => {
    expect(q('(0#`a)+1')).toBe("'type")
  })
  it('empty char vector plus long, like "a"+1', () => {
    expect(q('"a"+1')).toBe("'type")
    expect(q('(0#"a")+1')).toBe("'type")
  })
  it('neg of an empty symbol vector', () => {
    expect(q('neg 0#`a')).toBe(q('neg `a'))
  })
})

describe('deltas of an empty vector', () => {
  it('gives the same type as for a non-empty vector', () => {
    expect(q('type deltas 0#1h')).toBe(q('type deltas 1 2h'))
    expect(q('type deltas 0#2000.01.01')).toBe(q('type deltas 2000.01.01 2000.01.02'))
  })
})
