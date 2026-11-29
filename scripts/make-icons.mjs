// Generates the app icons (PNG files) using only Node's built-in modules.
// Usage: npm run icons      Output goes to public/icons/ and is committed to the repo.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const OUT_DIR = 'public/icons'
const BACKGROUND = [29, 78, 216] // blue-700
const MARK = [255, 255, 255] // white
const SAMPLES = 4 // each pixel is sampled 4x4 times and averaged, which smooths (anti-aliases) the edges

// ---------- PNG encoding ----------

// CRC-32 checksum, required at the end of every PNG chunk. The table is built once.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(bytes) {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// A PNG chunk is: length, 4-letter type, data, CRC of (type + data).
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

// Turns RGBA pixel data (4 bytes per pixel) into the bytes of a PNG file.
function encodePng(size, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0) // width
  header.writeUInt32BE(size, 4) // height
  header[8] = 8 // 8 bits per channel
  header[9] = 6 // colour type 6 = RGBA
  // Each row of image data starts with a filter byte; 0 means "no filter".
  const rowLength = size * 4
  const raw = Buffer.alloc((rowLength + 1) * size)
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (rowLength + 1) + 1, y * rowLength, (y + 1) * rowLength)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // the fixed PNG signature
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)), // IDAT holds the zlib-compressed pixels
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- drawing ----------
// Shapes are described in unit coordinates (0..1) so one design works at every size.

// Is the point inside a square with rounded corners (radius r) covering the whole icon?
function inRoundedSquare(x, y, r) {
  const dx = Math.max(r - x, x - (1 - r), 0)
  const dy = Math.max(r - y, y - (1 - r), 0)
  return dx * dx + dy * dy <= r * r
}

// Is the point inside the white "q": a ring plus a tail going down on its right side?
// `scale` shrinks the mark towards the centre (used to keep it inside the maskable safe zone).
function inMark(x, y, scale) {
  const u = (x - 0.5) / scale + 0.5 // undo the scaling
  const v = (y - 0.5) / scale + 0.5
  const distance = Math.hypot(u - 0.46, v - 0.44)
  const inRing = distance <= 0.24 && distance >= 0.12
  const inTail = u >= 0.58 && u <= 0.7 && v >= 0.44 && v <= 0.78
  return inRing || inTail
}

// Draws one icon. `rounded` cuts transparent corners; `markScale` sets how big the q is.
function drawIcon(size, { rounded, markScale }) {
  const rgba = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let background = 0 // how many sub-samples fall on the background
      let mark = 0 // how many fall on the white mark
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = (px + (sx + 0.5) / SAMPLES) / size
          const y = (py + (sy + 0.5) / SAMPLES) / size
          if (rounded && !inRoundedSquare(x, y, 0.2)) continue // outside the rounded corner: transparent
          background++
          if (inMark(x, y, markScale)) mark++
        }
      }
      const insideShare = background / (SAMPLES * SAMPLES) // 0..1: how much of the pixel is inside the icon shape
      const markShare = background > 0 ? mark / background : 0 // 0..1: how much of that inside part is white
      const offset = (py * size + px) * 4
      // Blend background and mark colours by the mark's share, channel by channel (red, green, blue).
      for (let c = 0; c < 3; c++) rgba[offset + c] = Math.round(BACKGROUND[c] * (1 - markShare) + MARK[c] * markShare)
      rgba[offset + 3] = Math.round(insideShare * 255) // alpha: transparent outside the rounded corners
    }
  }
  return encodePng(size, rgba)
}

// ---------- output ----------
const ICONS = [
  // iOS rounds the corners itself and shows transparent areas as black, so this one is a full square.
  ['apple-touch-icon-180.png', 180, { rounded: false, markScale: 1 }],
  ['icon-192.png', 192, { rounded: true, markScale: 1 }],
  ['icon-512.png', 512, { rounded: true, markScale: 1 }],
  // Maskable icons are cropped by the OS into any shape, so: full-bleed background and a smaller mark in the safe zone.
  ['icon-maskable-512.png', 512, { rounded: false, markScale: 0.8 }],
]

mkdirSync(OUT_DIR, { recursive: true })
for (const [name, size, options] of ICONS) {
  writeFileSync(`${OUT_DIR}/${name}`, drawIcon(size, options))
  console.log(`wrote ${OUT_DIR}/${name}`)
}
