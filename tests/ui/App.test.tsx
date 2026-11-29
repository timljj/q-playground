import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { presets } from '../../src/presets'

const editor = () => screen.getByRole('textbox', { name: /q script/i }) as HTMLTextAreaElement
const output = () => screen.getByRole('log')
const button = (name: string | RegExp) => screen.getByRole('button', { name })

// Replace the editor text the way typing would.
const setText = (value: string) => fireEvent.change(editor(), { target: { value } })

// Select a range in the editor and tell React about it (browsers fire `select`).
function select(start: number, end: number) {
  editor().setSelectionRange(start, end)
  fireEvent.select(editor())
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('running', () => {
  it('Run executes the whole script and shows echoes and values', async () => {
    render(<App />)
    setText('a:10\na*4')
    await userEvent.click(button('Run'))
    expect(within(output()).getByText('q) a:10')).toBeInTheDocument()
    expect(within(output()).getByText('40')).toBeInTheDocument()
  })

  it('Ctrl+Enter runs the whole script when nothing is selected, without adding a newline', () => {
    render(<App />)
    setText('1+1')
    editor().setSelectionRange(3, 3)
    const notPrevented = fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    expect(notPrevented).toBe(false)
    expect(editor().value).toBe('1+1')
    expect(within(output()).getByText('2')).toBeInTheDocument()
  })

  it('Ctrl+Enter runs only the selection when there is one', () => {
    render(<App />)
    setText('a:10\n20+22')
    editor().setSelectionRange(5, 10)
    fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
    expect(within(output()).getByText('42')).toBeInTheDocument()
    expect(within(output()).queryByText('q) a:10')).toBeNull()
  })

  it('Cmd+Enter works like Ctrl+Enter', () => {
    render(<App />)
    setText('5*5')
    editor().setSelectionRange(0, 0)
    fireEvent.keyDown(editor(), { key: 'Enter', metaKey: true })
    expect(within(output()).getByText('25')).toBeInTheDocument()
  })

  it('keeps one session across runs', async () => {
    render(<App />)
    setText('x:7')
    await userEvent.click(button('Run'))
    setText('x*6')
    await userEvent.click(button('Run'))
    expect(within(output()).getByText('42')).toBeInTheDocument()
  })

  it('shows an error result and stops the script there', async () => {
    render(<App />)
    setText('1+`a\n99')
    await userEvent.click(button('Run'))
    expect(within(output()).getByText("'type")).toBeInTheDocument()
    expect(within(output()).queryByText('99')).toBeNull()
  })

  it('does nothing visible for an empty script', async () => {
    render(<App />)
    setText('')
    await userEvent.click(button('Run'))
    expect(within(output()).queryByText(/^q\) /)).toBeNull()
  })
})

describe('Run selection button', () => {
  it('is disabled until something is selected', () => {
    render(<App />)
    setText('1+1')
    expect(button('Run selection')).toBeDisabled()
    select(0, 3)
    expect(button('Run selection')).toBeEnabled()
    select(1, 1)
    expect(button('Run selection')).toBeDisabled()
  })

  it('runs the remembered selection even after the editor lost focus', async () => {
    render(<App />)
    setText('a:10\n20+22')
    editor().focus()
    select(5, 10)
    act(() => editor().blur()) // tapping a button on iOS blurs the textarea
    await userEvent.click(button('Run selection'))
    expect(within(output()).getByText('42')).toBeInTheDocument()
    expect(within(output()).queryByText('q) a:10')).toBeNull()
  })

  it('forgets the selection once the text changes', () => {
    render(<App />)
    setText('1+1')
    select(0, 3)
    setText('1+2')
    expect(button('Run selection')).toBeDisabled()
  })
})

describe('Reset and Clear', () => {
  it('Clear empties the output but keeps session variables', async () => {
    render(<App />)
    setText('x:5')
    await userEvent.click(button('Run'))
    await userEvent.click(button('Clear'))
    expect(within(output()).queryByText(/^q\) /)).toBeNull()
    setText('x')
    await userEvent.click(button('Run'))
    expect(within(output()).getByText('5')).toBeInTheDocument()
  })

  it('Reset restores the sample tables and clears the output', async () => {
    render(<App />)
    setText('trade:5')
    await userEvent.click(button('Run'))
    await userEvent.click(button('Reset'))
    expect(within(output()).queryByText(/^q\) /)).toBeNull()
    setText('count trade')
    await userEvent.click(button('Run'))
    expect(within(output()).getByText('20')).toBeInTheDocument()
  })

  it('Reset leaves the editor text alone', async () => {
    render(<App />)
    setText('keep me')
    await userEvent.click(button('Reset'))
    expect(editor().value).toBe('keep me')
  })
})

describe('symbol bar', () => {
  it('inserts at the cursor and keeps focus and cursor in the editor', async () => {
    render(<App />)
    setText('ab')
    editor().setSelectionRange(1, 1)
    await userEvent.click(screen.getByRole('button', { name: '`' }))
    expect(editor().value).toBe('a`b')
    expect(document.activeElement).toBe(editor())
    expect(editor().selectionStart).toBe(2)
    expect(editor().selectionEnd).toBe(2)
  })

  it('replaces the selection', async () => {
    render(<App />)
    setText('abcd')
    editor().setSelectionRange(1, 3)
    await userEvent.click(screen.getByRole('button', { name: ';' }))
    expect(editor().value).toBe('a;d')
    expect(editor().selectionStart).toBe(2)
  })
})

describe('presets', () => {
  it('replaces the editor text with the chosen preset', async () => {
    render(<App />)
    setText('something else')
    const preset = presets.find((p) => p.name === 'Vectors')!
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /examples/i }), preset.name)
    expect(editor().value).toBe(preset.code)
  })
})

describe('autosave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('restores saved text after a remount', () => {
    const first = render(<App />)
    setText('til 5')
    act(() => vi.advanceTimersByTime(1000)) // let the debounce fire
    first.unmount()
    render(<App />)
    expect(editor().value).toBe('til 5')
  })

  it('does not write on every keystroke (debounced)', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<App />)
    setText('1')
    setText('12')
    setText('123')
    expect(setItem).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1000))
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('still renders and runs when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(<App />)
    setText('1+1')
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.click(button('Run'))
    expect(within(output()).getByText('2')).toBeInTheDocument()
  })

  it('still renders when even touching window.localStorage throws', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('denied')
    })
    render(<App />)
    expect(editor()).toBeInTheDocument()
  })
})

describe('layout', () => {
  it('is two equal columns from the lg breakpoint and stacked below it', () => {
    render(<App />)
    const main = screen.getByRole('main')
    expect(main).toHaveClass('grid-cols-1')
    expect(main).toHaveClass('lg:grid-cols-2')
  })

  it('never scrolls the page sideways', () => {
    render(<App />)
    expect(screen.getByRole('main').parentElement).toHaveClass('overflow-x-hidden')
  })
})

describe('accessibility labels', () => {
  it('uses the label "Output" only once', () => {
    render(<App />)
    expect(screen.getAllByLabelText('Output')).toHaveLength(1)
  })
})

describe('running a selected multi-line function', () => {
  it('runs a correctly indented selection', async () => {
    render(<App />)
    const script = 'f:{[a]\n  a+1\n  }\nf 2'
    setText(script)
    select(0, script.length)
    await userEvent.click(button(/run selection/i))
    expect(output()).toHaveTextContent('3')
  })
})
