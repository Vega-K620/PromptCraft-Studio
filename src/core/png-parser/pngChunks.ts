import { inflateZlib } from './inflate'
import type { PngReadResult, PngTextChunk } from './types'

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

const utf8StrictDecoder = new TextDecoder('utf-8', { fatal: true })
const utf8LooseDecoder = new TextDecoder('utf-8', { fatal: false })

function decodeLatin1(bytes: Uint8Array): string {
  let out = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length))
    out += String.fromCharCode(...slice)
  }
  return out
}

/**
 * Decodes PNG `tEXt` / `zTXt` payload text.
 * Standard PNG specifies ISO-8859-1, though ComfyUI and custom nodes frequently
 * write UTF-8 bytes directly into `tEXt`. Attempt strict UTF-8 first and fall
 * back to Latin-1 so both UTF-8 (Chinese/Unicode) and pure Latin-1 stay intact.
 */
function decodeTextChunkBytes(bytes: Uint8Array): string {
  try {
    return utf8StrictDecoder.decode(bytes)
  } catch {
    return decodeLatin1(bytes)
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  return utf8LooseDecoder.decode(bytes)
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) >>> 0) +
    ((bytes[offset + 1]! << 16) >>> 0) +
    ((bytes[offset + 2]! << 8) >>> 0) +
    (bytes[offset + 3]! >>> 0)
  )
}

function findNullByte(bytes: Uint8Array, start: number): number {
  for (let i = start; i < bytes.length; i += 1) {
    if (bytes[i] === 0) return i
  }
  return -1
}

function parseTEXtChunk(data: Uint8Array): PngTextChunk | null {
  const nullIdx = findNullByte(data, 0)
  if (nullIdx <= 0) return null
  const keyword = decodeLatin1(data.subarray(0, nullIdx))
  const text = decodeTextChunkBytes(data.subarray(nullIdx + 1))
  return {
    type: 'tEXt',
    keyword,
    text,
    compressed: false,
  }
}

function parseZTXtChunk(data: Uint8Array): PngTextChunk | null {
  const nullIdx = findNullByte(data, 0)
  if (nullIdx <= 0 || nullIdx + 2 > data.length) return null
  const keyword = decodeLatin1(data.subarray(0, nullIdx))
  const compressionMethod = data[nullIdx + 1]!
  if (compressionMethod !== 0) {
    throw new Error(`Unsupported zTXt compression method: ${compressionMethod}`)
  }
  const compressedBytes = data.subarray(nullIdx + 2)
  const inflated = inflateZlib(compressedBytes)
  return {
    type: 'zTXt',
    keyword,
    text: decodeTextChunkBytes(inflated),
    compressed: true,
  }
}

function parseITXtChunk(data: Uint8Array): PngTextChunk | null {
  const kwEnd = findNullByte(data, 0)
  if (kwEnd <= 0 || kwEnd + 3 > data.length) return null

  const keyword = decodeLatin1(data.subarray(0, kwEnd))
  const compressionFlag = data[kwEnd + 1]!
  const compressionMethod = data[kwEnd + 2]!

  const langEnd = findNullByte(data, kwEnd + 3)
  if (langEnd === -1) return null
  const languageTag = decodeLatin1(data.subarray(kwEnd + 3, langEnd))

  const transEnd = findNullByte(data, langEnd + 1)
  if (transEnd === -1) return null
  const translatedKeyword = decodeUtf8(data.subarray(langEnd + 1, transEnd))

  const textBytes = data.subarray(transEnd + 1)
  let text: string
  if (compressionFlag === 1) {
    if (compressionMethod !== 0) {
      throw new Error(`Unsupported iTXt compression method: ${compressionMethod}`)
    }
    const inflated = inflateZlib(textBytes)
    text = decodeUtf8(inflated)
  } else if (compressionFlag === 0) {
    text = decodeUtf8(textBytes)
  } else {
    throw new Error(`Invalid iTXt compression flag: ${compressionFlag}`)
  }

  return {
    type: 'iTXt',
    keyword,
    text,
    compressed: compressionFlag === 1,
    languageTag: languageTag || undefined,
    translatedKeyword: translatedKeyword || undefined,
  }
}

/**
 * Checks whether the provided buffer begins with the standard 8-byte PNG signature.
 */
export function isPngBuffer(input: ArrayBuffer | Uint8Array): boolean {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length < PNG_SIGNATURE.length) return false
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

/**
 * Reads `IHDR`, `tEXt`, `iTXt` (including zlib-compressed), and `zTXt` chunks
 * from a binary PNG buffer in pure TypeScript.
 */
export function readPngTextChunks(
  input: ArrayBuffer | Uint8Array,
): PngReadResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (!isPngBuffer(bytes)) {
    throw new Error('无效的 PNG 文件：缺少标准 PNG 文件头签名')
  }

  let width: number | undefined
  let height: number | undefined
  const chunks: PngTextChunk[] = []
  const textMap: Record<string, string> = {}

  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset)
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    )

    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const nextOffset = dataEnd + 4 // + 4-byte CRC

    if (dataEnd > bytes.length || nextOffset > bytes.length) {
      // Stop cleanly if trailing bytes are truncated
      break
    }

    const chunkData = bytes.subarray(dataStart, dataEnd)

    if (type === 'IHDR' && chunkData.length >= 8) {
      width = readUint32BE(chunkData, 0)
      height = readUint32BE(chunkData, 4)
    } else if (type === 'tEXt') {
      const parsed = parseTEXtChunk(chunkData)
      if (parsed) {
        chunks.push(parsed)
        textMap[parsed.keyword] = parsed.text
      }
    } else if (type === 'iTXt') {
      const parsed = parseITXtChunk(chunkData)
      if (parsed) {
        chunks.push(parsed)
        textMap[parsed.keyword] = parsed.text
      }
    } else if (type === 'zTXt') {
      const parsed = parseZTXtChunk(chunkData)
      if (parsed) {
        chunks.push(parsed)
        textMap[parsed.keyword] = parsed.text
      }
    } else if (type === 'IEND') {
      break
    }

    offset = nextOffset
  }

  return {
    width,
    height,
    chunks,
    textMap,
  }
}
