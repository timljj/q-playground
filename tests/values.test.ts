import { describe, it, expect } from 'vitest'
import {
  long, float, bool, sym, longs, floats, syms, str, list, dict, table, keyed,
  isAtom, isVector, count, toItems, fromItems, emptyVector,
} from '../src/q/values'

describe('values', () => {
  it('builds atoms with a type tag', () => {
    expect(long(5)).toEqual({ tag: 'atom', type: 'long', value: 5 })
    expect(bool(true)).toEqual({ tag: 'atom', type: 'boolean', value: 1 })
    expect(sym('a')).toEqual({ tag: 'atom', type: 'symbol', value: 'a' })
    expect(isAtom(float(1.5))).toBe(true)
    expect(isAtom(longs([1]))).toBe(false)
  })
  it('builds typed vectors', () => {
    expect(longs([1, 2])).toEqual({ tag: 'vector', type: 'long', items: [1, 2] })
    expect(isVector(floats([1]))).toBe(true)
    expect(str('ab')).toEqual({ tag: 'vector', type: 'char', items: ['a', 'b'] })
    expect(syms(['a', 'b']).items).toEqual(['a', 'b'])
  })
  it('counts items of every shape', () => {
    expect(count(long(1))).toBe(1)
    expect(count(longs([1, 2, 3]))).toBe(3)
    expect(count(list([long(1), sym('a')]))).toBe(2)
    expect(count(dict(syms(['a', 'b']), longs([1, 2])))).toBe(2)
    expect(count(table(['a'], [longs([1, 2, 3])]))).toBe(3)
    expect(count(emptyVector('long'))).toBe(0)
  })
  it('turns a vector into atoms and back', () => {
    const items = toItems(longs([1, 2]))
    expect(items).toEqual([long(1), long(2)])
    expect(fromItems(items)).toEqual(longs([1, 2]))
  })
  it('keeps mixed items as a general list', () => {
    expect(fromItems([long(1), sym('a')]).tag).toBe('list')
    expect(fromItems([long(1), float(2)]).tag).toBe('list')
  })
  it('turns an empty item array into an empty general list', () => {
    expect(fromItems([])).toEqual(list([]))
  })
  it('builds keyed tables from a key table and value table', () => {
    const k = table(['k'], [longs([1])])
    const v = table(['v'], [longs([2])])
    expect(keyed(k, v).tag).toBe('keyed')
    expect(count(keyed(k, v))).toBe(1)
  })
})
