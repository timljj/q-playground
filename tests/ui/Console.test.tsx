import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import Console from '../../src/ui/Console'
import { createSession, runScript, type RunResult } from '../../src/q'

const run = (src: string): RunResult[] => runScript(src, createSession())

describe('Console', () => {
  it('shows a hint when there is no output yet', () => {
    render(<Console results={[]} />)
    expect(screen.getByText(/run some q/i)).toBeInTheDocument()
  })

  it('echoes the source with a q) prefix, then the value', () => {
    render(<Console results={run('2*3+4')} />)
    expect(screen.getByText('q) 2*3+4')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
  })

  it('shows only the echo for silent results', () => {
    const { container } = render(<Console results={run('x:5')} />)
    expect(screen.getByText('q) x:5')).toBeInTheDocument()
    expect(container.querySelectorAll('pre')).toHaveLength(0)
  })

  it('shows errors in red', () => {
    render(<Console results={run('1+`a')} />)
    const error = screen.getByText("'type")
    expect(error).toHaveClass('text-red-700')
    expect(error).toHaveAttribute('data-kind', 'error')
  })

  it('renders table results as an HTML table', () => {
    render(<Console results={run('select from trade')} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('keeps results in order, newest last', () => {
    render(<Console results={[...run('1+1'), ...run('7+7')]} />)
    const echoes = screen.getAllByText(/^q\) /).map((e) => e.textContent)
    expect(echoes).toEqual(['q) 1+1', 'q) 7+7'])
  })

  describe('auto-scroll', () => {
    afterEach(() => {
      // Remove the fake scrollHeight so other tests see jsdom's default.
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight
    })

    it('scrolls to the bottom when results change', () => {
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 500 })
      const { rerender } = render(<Console results={run('1')} />)
      const log = screen.getByRole('log')
      expect(log.scrollTop).toBe(500)
      log.scrollTop = 0
      rerender(<Console results={[...run('1'), ...run('2')]} />)
      expect(log.scrollTop).toBe(500)
    })
  })
})

describe('Console echo and labels', () => {
  it('keeps the line breaks of a multi-line echo', () => {
    render(<Console results={run('f:{[a]\n  a+1\n  }')} />)
    const echo = screen.getByText(/^q\) f:/)
    expect(echo).toHaveClass('whitespace-pre-wrap') // CSS that shows \n as a real line break
    expect(echo.textContent).toContain('\n')
  })

  it('does not label the log "Output" (the surrounding section already uses that name)', () => {
    render(<Console results={[]} />)
    expect(screen.getByRole('log')).not.toHaveAccessibleName('Output')
  })
})
