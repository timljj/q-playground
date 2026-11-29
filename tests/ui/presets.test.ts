import { describe, expect, it } from 'vitest'
import { presets } from '../../src/presets'
import { createSession, runScript } from '../../src/q'

describe('presets', () => {
  it('includes the required example scripts', () => {
    expect(presets.map((p) => p.name)).toEqual(
      expect.arrayContaining(['Basics', 'Vectors', 'Adverbs', 'Dicts & tables', 'q-SQL on trade', 'q-SQL on quote']),
    )
  })

  it('has unique ids', () => {
    expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length)
  })

  it.each(presets.map((p) => [p.name, p.code]))('%s runs with no error results', (_name, code) => {
    const results = runScript(code, createSession())
    expect(results.length).toBeGreaterThan(0)
    expect(results.filter((r) => r.kind === 'error')).toEqual([])
  })

  it('every preset is fine to run twice in one session', () => {
    const session = createSession()
    for (const p of presets) {
      expect(runScript(p.code, session).some((r) => r.kind === 'error')).toBe(false)
    }
  })
})
