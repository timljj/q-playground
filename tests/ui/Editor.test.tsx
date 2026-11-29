import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Editor from '../../src/ui/Editor'

function setup(value = 'a:1\nb:2') {
  const props = { onChange: vi.fn(), onRunShortcut: vi.fn(), onSelectionChange: vi.fn() }
  const textareaRef = createRef<HTMLTextAreaElement>()
  render(<Editor value={value} textareaRef={textareaRef} {...props} />)
  return { ...props, textarea: screen.getByRole('textbox', { name: /q script/i }) as HTMLTextAreaElement }
}

describe('Editor', () => {
  it('turns off every iOS text helper that would corrupt q code', () => {
    const { textarea } = setup()
    expect(textarea).toHaveAttribute('autocapitalize', 'off')
    expect(textarea).toHaveAttribute('autocorrect', 'off')
    expect(textarea).toHaveAttribute('autocomplete', 'off')
    expect(textarea).toHaveAttribute('spellcheck', 'false')
  })

  it('uses a monospace font of at least 16px so iOS does not zoom on focus', () => {
    const { textarea } = setup()
    expect(textarea).toHaveClass('font-mono')
    expect(textarea).toHaveClass('text-base') // text-base = 16px
  })

  it('shows one gutter number per line, including a trailing empty line', () => {
    setup('a\nb\nc\n')
    expect(screen.getByTestId('gutter').textContent).toBe('1234')
  })

  it('shows a single line number for empty text', () => {
    setup('')
    expect(screen.getByTestId('gutter').textContent).toBe('1')
  })

  it('keeps the gutter in sync with textarea scrolling', () => {
    const { textarea } = setup()
    textarea.scrollTop = 40
    fireEvent.scroll(textarea)
    expect(screen.getByTestId('gutter-numbers')).toHaveStyle({ transform: 'translateY(-40px)' })
  })

  it('reports typed text', () => {
    const { textarea, onChange } = setup('')
    fireEvent.change(textarea, { target: { value: '1+1' } })
    expect(onChange).toHaveBeenCalledWith('1+1')
  })

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('%s+Enter runs with the current selection and blocks the newline', (_name, modifier) => {
    const { textarea, onRunShortcut } = setup('a:1\nb:2')
    textarea.setSelectionRange(4, 7)
    const notPrevented = fireEvent.keyDown(textarea, { key: 'Enter', ...modifier })
    expect(notPrevented).toBe(false) // false means preventDefault was called
    expect(onRunShortcut).toHaveBeenCalledExactlyOnceWith({ start: 4, end: 7 })
  })

  it('leaves plain Enter and Shift+Enter alone', () => {
    const { textarea, onRunShortcut } = setup()
    expect(fireEvent.keyDown(textarea, { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true })).toBe(true)
    expect(onRunShortcut).not.toHaveBeenCalled()
  })

  it.each(['select', 'keyUp', 'pointerUp'] as const)('reports the selection on %s', (event) => {
    const { textarea, onSelectionChange } = setup('abcdef')
    textarea.setSelectionRange(1, 4)
    fireEvent[event](textarea)
    expect(onSelectionChange).toHaveBeenLastCalledWith({ start: 1, end: 4 })
  })
})
