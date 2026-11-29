import { describe, expect, it } from 'vitest'
import { insertAtSelection } from '../../src/ui/textEdit'

describe('insertAtSelection', () => {
  it('inserts at a caret', () => {
    expect(insertAtSelection('abcd', { start: 2, end: 2 }, ';')).toEqual({ text: 'ab;cd', caret: 3 })
  })
  it('replaces a selection', () => {
    expect(insertAtSelection('abcd', { start: 1, end: 3 }, ';')).toEqual({ text: 'a;d', caret: 2 })
  })
  it('works at the start, the end and in empty text', () => {
    expect(insertAtSelection('ab', { start: 0, end: 0 }, '`').text).toBe('`ab')
    expect(insertAtSelection('ab', { start: 2, end: 2 }, '`').text).toBe('ab`')
    expect(insertAtSelection('', { start: 0, end: 0 }, '`')).toEqual({ text: '`', caret: 1 })
  })
  it('clamps a selection that is past the end of the text', () => {
    expect(insertAtSelection('ab', { start: 5, end: 9 }, '!')).toEqual({ text: 'ab!', caret: 3 })
  })
})
