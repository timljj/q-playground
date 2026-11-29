import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Reads width and height from the PNG header (IHDR chunk) and checks the PNG signature.
function pngSize(file: string) {
  const bytes = readFileSync(file)
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  const view = new DataView(bytes.buffer, bytes.byteOffset) // DataView reads multi-byte numbers (big-endian by default)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

describe('generated icons', () => {
  it.each([
    ['apple-touch-icon-180.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['icon-maskable-512.png', 512],
  ])('%s is a square PNG of the right size (%i)', (name, size) => {
    expect(pngSize(`public/icons/${name}`)).toEqual({ width: size, height: size })
  })
})
