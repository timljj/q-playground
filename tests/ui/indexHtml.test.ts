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

// The Content-Security-Policy <meta> tag: GitHub Pages cannot send headers, so this is how the policy is delivered.
describe('index.html Content-Security-Policy', () => {
  // Pull the policy text out of <meta http-equiv="Content-Security-Policy" content="...">.
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)?.[1] ?? ''

  it('has a CSP meta tag', () => expect(policy).not.toBe(''))
  it('defaults every source to this origin', () => expect(policy).toContain("default-src 'self'"))
  it('blocks plugins and <object>', () => expect(policy).toContain("object-src 'none'"))
  it('stops <base> hijacking relative URLs', () => expect(policy).toContain("base-uri 'self'"))
  it('forbids form submissions', () => expect(policy).toContain("form-action 'none'"))
  it('never allows eval', () => expect(policy).not.toContain("'unsafe-eval'"))
  it('never allows inline scripts', () => expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/))
  it('omits directives that browsers ignore in a meta tag', () => {
    expect(policy).not.toContain('frame-ancestors')
    expect(policy).not.toContain('report-uri')
    expect(policy).not.toContain('sandbox')
  })
})
