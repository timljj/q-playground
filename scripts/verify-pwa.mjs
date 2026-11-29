// Checks that a finished `vite build` produced an installable, offline-capable PWA.
// Usage: node scripts/verify-pwa.mjs   (run after `vite build`; npm run verify:pwa does both)
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dist = 'dist'
const problems = [] // every failed check is collected so one run reports everything wrong

// Records a problem when `condition` is false.
const check = (condition, message) => {
  if (!condition) problems.push(message)
}

const manifestPath = join(dist, 'manifest.webmanifest')
check(existsSync(manifestPath), 'dist/manifest.webmanifest is missing')

if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  check(manifest.name === 'q Playground', `manifest name is "${manifest.name}"`)
  check(manifest.short_name === 'q Play', `manifest short_name is "${manifest.short_name}"`)
  check(manifest.display === 'standalone', `manifest display is "${manifest.display}"`)
  check(manifest.start_url === '/q-playground/', `manifest start_url is "${manifest.start_url}"`)
  check(manifest.scope === '/q-playground/', `manifest scope is "${manifest.scope}"`)
  const sizes = (manifest.icons ?? []).map((i) => `${i.sizes}${i.purpose ? ' ' + i.purpose : ''}`)
  check(sizes.includes('192x192'), 'manifest has no 192x192 icon')
  check(sizes.includes('512x512'), 'manifest has no 512x512 icon')
  check(sizes.includes('512x512 maskable'), 'manifest has no maskable 512x512 icon')
}

check(existsSync(join(dist, 'sw.js')), 'dist/sw.js (service worker) is missing')

// The service worker must list built assets in its precache, or the app will not work offline.
if (existsSync(join(dist, 'sw.js'))) {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
  check(sw.includes('precacheAndRoute'), 'service worker does not precache anything')
  const assets = existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')) : []
  check(assets.some((f) => f.endsWith('.js')), 'dist/assets has no JavaScript bundle')
  for (const file of assets.filter((f) => f.endsWith('.js') || f.endsWith('.css'))) {
    check(sw.includes(file), `service worker does not precache assets/${file}`)
  }
}

if (problems.length > 0) {
  console.error('PWA check FAILED:\n - ' + problems.join('\n - '))
  process.exit(1)
}
console.log('PWA check passed: manifest, icons and service worker precache look good.')
