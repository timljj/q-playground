import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TableView from '../../src/ui/TableView'
import ValueView from '../../src/ui/ValueView'
import { valueOf } from './helpers'
import { isKeyed, isTable } from '../../src/q'

// Narrow a QValue to a table or keyed table for TableView's props.
function tableValue(src: string) {
  const v = valueOf(src)
  if (!isTable(v) && !isKeyed(v)) throw new Error('not a table')
  return v
}

describe('TableView', () => {
  it('renders header cells and one body row per table row', () => {
    render(<TableView value={tableValue('select sym,price from trade where sym=`AAPL')} />)
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['sym', 'price'])
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(1 + 8) // header row + 8 AAPL trades
    expect(within(rows[1]).getAllByRole('cell')[0]).toHaveTextContent('AAPL') // symbol shown without backtick
  })

  it('has a sticky header and no key divider for a plain table', () => {
    const { container } = render(<TableView value={tableValue('select from trade')} />)
    expect(screen.getAllByRole('columnheader')[0]).toHaveClass('sticky')
    expect(container.querySelector('[data-key-divider]')).toBeNull()
  })

  it('draws a divider after the last key column of a keyed table', () => {
    const { container } = render(<TableView value={tableValue('select max price by sym from trade')} />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['sym', 'price'])
    const dividerHeaders = container.querySelectorAll('th[data-key-divider]')
    expect(dividerHeaders).toHaveLength(1)
    expect(dividerHeaders[0]).toHaveTextContent('sym')
    expect(container.querySelectorAll('td[data-key-divider]')).toHaveLength(3) // one per row (3 syms)
  })

  it('caps at 100 rows and says how many more there are', () => {
    render(<TableView value={tableValue('([] a:til 150)')} />)
    expect(screen.getAllByRole('row')).toHaveLength(101)
    expect(screen.getByText('50 more rows')).toBeInTheDocument()
  })

  it('shows no note at exactly 100 rows and uses singular for one extra row', () => {
    const { unmount } = render(<TableView value={tableValue('([] a:til 100)')} />)
    expect(screen.queryByText(/more row/)).toBeNull()
    unmount()
    render(<TableView value={tableValue('([] a:til 101)')} />)
    expect(screen.getByText('1 more row')).toBeInTheDocument()
  })

  it('scrolls inside its own container so the page never scrolls sideways', () => {
    const { container } = render(<TableView value={tableValue('select from trade')} />)
    expect(container.querySelector('.overflow-auto')).not.toBeNull()
  })

  it('renders an empty table as a header only', () => {
    render(<TableView value={tableValue('select from trade where size>100000')} />)
    expect(screen.getAllByRole('row')).toHaveLength(1)
  })
})

describe('ValueView', () => {
  it('uses a table for tables', () => {
    render(<ValueView value={valueOf('select from trade')} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('uses a table for keyed tables', () => {
    render(<ValueView value={valueOf('select max price by sym from trade')} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('uses preformatted q text for everything else', () => {
    const { container } = render(<ValueView value={valueOf('1 2 3+10')} />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(container.querySelector('pre')).toHaveTextContent('11 12 13')
  })

  it('keeps a dictionary as text', () => {
    const { container } = render(<ValueView value={valueOf('`a`b!1 2')} />)
    expect(container.querySelector('pre')).toHaveTextContent('a| 1')
  })
})
