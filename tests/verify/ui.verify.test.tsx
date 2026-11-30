// Verification tests for the table display component.
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TableView from '../../src/ui/TableView'
import { valueOf } from '../ui/helpers'
import { isKeyed } from '../../src/q'

describe('TableView with repeated column names', () => {
  afterEach(() => {
    vi.restoreAllMocks() // put the real console.error back after each test
  })

  it('renders without React duplicate-key warnings', () => {
    // Here the key column and the value column are both called "size" (select refuses that, a literal allows it). TableView uses the
    // column name as the React `key`, and React needs keys to be unique among siblings:
    // duplicates make React print a warning and can mix up cells when the table re-renders.
    // Using the column position as the key avoids this whatever the names are.
    const value = valueOf('([size:100 200] size:1 2)')
    if (!isKeyed(value)) throw new Error('expected a keyed table')

    // vi.spyOn replaces console.error with a recorder; mockImplementation keeps the output quiet.
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<TableView value={value} />)
    const keyWarnings = errors.mock.calls.filter((args) => String(args[0]).includes('same key'))
    expect(keyWarnings).toEqual([])
  })
})
