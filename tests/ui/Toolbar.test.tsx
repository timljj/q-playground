import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Toolbar from '../../src/ui/Toolbar'
import { presets } from '../../src/presets'

function setup(canRunSelection = true) {
  const handlers = { onRun: vi.fn(), onRunSelection: vi.fn(), onReset: vi.fn(), onClear: vi.fn(), onPreset: vi.fn() }
  render(<Toolbar canRunSelection={canRunSelection} {...handlers} />)
  return handlers
}

describe('Toolbar', () => {
  it.each([
    ['Run', 'onRun'],
    ['Run selection', 'onRunSelection'],
    ['Reset', 'onReset'],
    ['Clear', 'onClear'],
  ] as const)('the %s button calls %s', async (name, handler) => {
    const handlers = setup()
    await userEvent.click(screen.getByRole('button', { name }))
    expect(handlers[handler]).toHaveBeenCalledOnce()
  })

  it('disables Run selection when nothing is selected', async () => {
    const handlers = setup(false)
    const button = screen.getByRole('button', { name: 'Run selection' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(handlers.onRunSelection).not.toHaveBeenCalled()
  })

  it('lists every preset and reports the chosen one', async () => {
    const handlers = setup()
    const menu = screen.getByRole('combobox', { name: /examples/i })
    for (const p of presets) expect(screen.getByRole('option', { name: p.name })).toBeInTheDocument()
    await userEvent.selectOptions(menu, 'Vectors')
    expect(handlers.onPreset).toHaveBeenCalledWith(presets.find((p) => p.name === 'Vectors')!.id)
  })

  it('makes every control at least 44px tall', () => {
    setup()
    for (const b of screen.getAllByRole('button')) expect(b).toHaveClass('min-h-11')
    expect(screen.getByRole('combobox')).toHaveClass('min-h-11')
  })
})
