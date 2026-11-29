import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const html = readFileSync('index.html', 'utf8')

describe('index.html', () => {
  it('covers the iPad safe areas', () => expect(html).toContain('viewport-fit=cover'))
  it('has a 180px apple touch icon', () => expect(html).toMatch(/rel="apple-touch-icon"[^>]*180/))
  it('is installable as a standalone iOS web app', () => {
    expect(html).toContain('apple-mobile-web-app-capable')
    expect(html).toContain('name="theme-color"')
  })
  it('loads no external resources', () => expect(html).not.toMatch(/https?:\/\//))
})
