import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SymbolBar from '../../src/ui/SymbolBar'

const SYMBOLS = ['`', ';', ':', '[', ']', '{', '}', '(', ')', '/', '\\', '!', '#', '%', '~', "'", '"', '|', '_']

describe('SymbolBar', () => {
  it('has a button for every q symbol', () => {
    render(<SymbolBar onInsert={() => {}} />)
    for (const s of SYMBOLS) expect(screen.getByRole('button', { name: s })).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(SYMBOLS.length)
  })

  it('calls onInsert with the tapped character', async () => {
    const onInsert = vi.fn()
    render(<SymbolBar onInsert={onInsert} />)
    await userEvent.click(screen.getByRole('button', { name: '{' }))
    expect(onInsert).toHaveBeenCalledExactlyOnceWith('{')
  })

  it('keeps buttons at least 44px tall and does not steal focus from the editor', () => {
    render(<SymbolBar onInsert={() => {}} />)
    const button = screen.getByRole('button', { name: ';' })
    expect(button).toHaveClass('min-h-11')
    // dispatchEvent returns false when preventDefault was called, which stops the focus change.
    expect(button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))).toBe(false)
  })
})
