// Fix round 4: in with a general list, enlist, display of one-item and nested lists.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('in keeps its simple-list behaviour', () => {
  it('is atomwise over x when y is a simple list', () => {
    expect(q('1 5 in 1 2 3')).toBe('10b')
  })
  it('is atomwise for an atom list y of mixed types', () => {
    expect(q('1 2 in (1;`a)')).toBe('10b')
  })
  it('tests an atom x against the atoms of a general list', () => {
    expect(q('1 in (1;2 3)')).toBe('1b')
  })
  it('is type-sensitive when a whole vector is tested', () => {
    expect(q('1 2 in (1 2h;9)')).toBe('0b')
  })
  it('does not find a vector in an empty list', () => {
    expect(q('1 2 in ()')).toBe('00b')
  })
})

describe('enlist', () => {
  it('turns a dictionary into a table that prints with its columns', () => {
    expect(q('enlist `a`b!1 2')).toBe('a b\n---\n1 2')
  })
  it('keeps a list-valued entry as one cell', () => {
    expect(q('count enlist `a`b!(1;2 3)')).toBe('1')
  })
  it('joins two arguments', () => {
    expect(q('enlist[1;2]')).toBe('1 2')
  })
  it('joins three arguments of different types into a general list', () => {
    expect(q('type enlist[1;`a;"x"]')).toBe('0h')
  })
  it('still works with one argument', () => {
    expect(q('enlist 5')).toBe(',5')
  })
})

describe('one-item lists of lists print with a leading comma', () => {
  it('enlist of a vector', () => {
    expect(q('enlist 1 2')).toBe(',1 2')
  })
  it('enlist of enlist', () => {
    expect(q('enlist enlist 1')).toBe(',,1')
  })
  it('enlist of a string', () => {
    expect(q('enlist "ab"')).toBe(',"ab"')
  })
})

describe('nested lists', () => {
  it('prints symbol rows aligned without backticks', () => {
    expect(q('(`a`bb;`ccc`d)')).toBe('a   bb\nccc d')
  })
  it('prints a list of strings in a list on one row', () => {
    expect(q('enlist ("ab";"cd")')).toBe(',"ab" "cd"')
  })
  it('keeps one string per line for a plain list of strings', () => {
    expect(q('("ab";"cd")')).toBe('"ab"\n"cd"')
  })
})
