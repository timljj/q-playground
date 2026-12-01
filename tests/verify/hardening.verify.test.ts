// Verification test for the security-hardening change to vite.config.ts.
// vite-plugin-pwa (v2.0.0, resolveOptions) only turns on workbox `skipWaiting` + `clientsClaim` for
// registerType 'autoUpdate' when `injectRegister` is left at 'auto' (or unset). Setting it explicitly to
// 'script' silently turns "autoUpdate" into "wait until every tab/app window is closed": the built sw.js
// loses `self.skipWaiting(), e.clientsClaim()` and gains a SKIP_WAITING message listener instead.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// vite.config.ts is read as text so the test needs no build step (tests run before the build in CI).
const config = readFileSync('vite.config.ts', 'utf8')

describe('service worker still auto-updates after the CSP change', () => {
  it('keeps skipWaiting + clientsClaim when registerType is autoUpdate', () => {
    expect(config).toMatch(/registerType:\s*'autoUpdate'/)
    // Which injectRegister value is configured (undefined when the option is absent).
    const injectRegister = config.match(/injectRegister:\s*'([^']*)'/)?.[1]
    const pluginTurnsThemOn = injectRegister === undefined || injectRegister === 'auto'
    const configTurnsThemOn = /skipWaiting:\s*true/.test(config) && /clientsClaim:\s*true/.test(config)
    // Fails today: injectRegister is 'script' and the workbox block sets neither option.
    expect(pluginTurnsThemOn || configTurnsThemOn).toBe(true)
  })
})
