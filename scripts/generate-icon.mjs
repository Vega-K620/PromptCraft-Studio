import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const BUILD_DIR = path.resolve(__dirname, '..', 'build')

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function u32BE(val) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(val >>> 0, 0)
  return b
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = u32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([u32BE(data.length), typeBuf, data, crc])
}

function encodePngRGBA(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const rowStride = width * 4
  const raw = Buffer.alloc((rowStride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (rowStride + 1)
    raw[rowStart] = 0 // filter none
    rgba.copy(raw, rowStart + 1, y * rowStride, (y + 1) * rowStride)
  }

  const compressed = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax
  const vy = by - ay
  const wx = px - ax
  const wy = py - ay
  const c1 = wx * vx + wy * vy
  if (c1 <= 0) return Math.hypot(px - ax, py - ay)
  const c2 = vx * vx + vy * vy
  if (c2 <= c1) return Math.hypot(px - bx, py - by)
  const t = c1 / c2
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy))
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r
  const qy = Math.abs(py - cy) - hh + r
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  )
}

function pointInDiamond(px, py, cx, cy, rx, ry) {
  return Math.abs(px - cx) / rx + Math.abs(py - cy) / ry <= 1
}

function blendOver(dst, src) {
  const sa = src[3]
  if (sa <= 0) return dst
  const da = dst[3]
  const outA = sa + da * (1 - sa)
  if (outA <= 0) return [0, 0, 0, 0]
  return [
    (src[0] * sa + dst[0] * da * (1 - sa)) / outA,
    (src[1] * sa + dst[1] * da * (1 - sa)) / outA,
    (src[2] * sa + dst[2] * da * (1 - sa)) / outA,
    outA,
  ]
}

/**
 * Renders the PromptCraft Studio OLED dark + emerald layered icon at `size x size`
 * with 4x4 supersampling anti-aliasing. Coordinates are normalized to 64x64 viewBox.
 */
function renderIconRGBA(size) {
  const buf = Buffer.alloc(size * size * 4)
  const samples = 4

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let rAcc = 0
      let gAcc = 0
      let bAcc = 0
      let aAcc = 0

      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = ((x + (sx + 0.5) / samples) / size) * 64
          const py = ((y + (sy + 0.5) / samples) / size) * 64

          let col = [0, 0, 0, 0]

          // Rounded dark OLED container
          const dRect = sdRoundedRect(px, py, 32, 32, 30, 30, 14)
          if (dRect <= 0) {
            // Subtle vertical OLED depth gradient
            const grad = Math.min(1, Math.max(0, py / 64))
            const bgR = 15 + grad * 8
            const bgG = 23 + grad * 11
            const bgB = 42 + grad * 14
            col = [bgR, bgG, bgB, 1]

            // Subtle emerald glow around center
            const glowDist = Math.hypot(px - 32, py - 27)
            if (glowDist < 24) {
              const gAlpha = (1 - glowDist / 24) * 0.14
              col = blendOver(col, [34, 197, 94, gAlpha])
            }
          }

          // Outer emerald border stroke (width 2.8)
          if (Math.abs(dRect + 1.2) <= 1.45) {
            col = blendOver(col, [34, 197, 94, 0.72])
          }

          // Top diamond fill: (32,15) -> (50,24) -> (32,33) -> (14,24)
          if (pointInDiamond(px, py, 32, 24, 18, 9)) {
            col = blendOver(col, [34, 197, 94, 0.24])
          }

          // Top diamond stroke (#22C55E)
          const topD = Math.min(
            distToSegment(px, py, 32, 15, 50, 24),
            distToSegment(px, py, 50, 24, 32, 33),
            distToSegment(px, py, 32, 33, 14, 24),
            distToSegment(px, py, 14, 24, 32, 15),
          )
          if (topD <= 1.75) {
            col = blendOver(col, [34, 197, 94, 1])
          }

          // Middle chevron layer (#34D399)
          const midD = Math.min(
            distToSegment(px, py, 14, 33, 32, 42),
            distToSegment(px, py, 32, 42, 50, 33),
          )
          if (midD <= 1.75) {
            col = blendOver(col, [52, 211, 153, 1])
          }

          // Bottom chevron layer (#38BDF8)
          const botD = Math.min(
            distToSegment(px, py, 14, 41.5, 32, 50.5),
            distToSegment(px, py, 32, 50.5, 50, 41.5),
          )
          if (botD <= 1.75) {
            col = blendOver(col, [56, 189, 248, 1])
          }

          rAcc += col[0] * col[3]
          gAcc += col[1] * col[3]
          bAcc += col[2] * col[3]
          aAcc += col[3]
        }
      }

      const n = samples * samples
      const alpha = aAcc / n
      const idx = (y * size + x) * 4
      if (alpha > 0) {
        buf[idx] = Math.round(Math.min(255, rAcc / aAcc))
        buf[idx + 1] = Math.round(Math.min(255, gAcc / aAcc))
        buf[idx + 2] = Math.round(Math.min(255, bAcc / aAcc))
        buf[idx + 3] = Math.round(Math.min(255, alpha * 255))
      } else {
        buf[idx] = 0
        buf[idx + 1] = 0
        buf[idx + 2] = 0
        buf[idx + 3] = 0
      }
    }
  }

  return buf
}

function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type = 1 (ICO)
  header.writeUInt16LE(entries.length, 4)

  const dirEntries = []
  let offset = 6 + entries.length * 16

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16)
    entry[0] = size >= 256 ? 0 : size
    entry[1] = size >= 256 ? 0 : size
    entry[2] = 0 // palette colors
    entry[3] = 0 // reserved
    entry.writeUInt16LE(1, 4) // color planes
    entry.writeUInt16LE(32, 6) // bits per pixel
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += png.length
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)])
}

fs.mkdirSync(BUILD_DIR, { recursive: true })
const sizes = [16, 24, 32, 48, 64, 128, 256]
const pngEntries = sizes.map((size) => {
  const rgba = renderIconRGBA(size)
  const png = encodePngRGBA(size, size, rgba)
  return { size, png }
})

const png256 = pngEntries.find((e) => e.size === 256).png
const icoBuffer = buildIcoFromPngs(pngEntries)

fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), png256)
fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), icoBuffer)
console.log(
  `[PromptCraft Studio] Generated build/icon.png (${png256.length}B) and build/icon.ico (${icoBuffer.length}B, ${sizes.join('/')}px)`,
)
