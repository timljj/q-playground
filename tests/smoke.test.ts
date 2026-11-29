import { describe, it, expect } from 'vitest'

describe('scaffold', () => {
  it('runs vitest with a jsdom DOM and jest-dom matchers', () => {
    const el = document.createElement('div') // jsdom provides `document`
    el.textContent = 'hello'
    document.body.appendChild(el)
    expect(el).toBeInTheDocument() // matcher from jest-dom
    expect(el).toHaveTextContent('hello')
  })
})
