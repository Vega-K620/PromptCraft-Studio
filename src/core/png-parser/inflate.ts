/**
 * Pure TypeScript synchronous RFC 1950 (zlib) + RFC 1951 (DEFLATE) decompressor.
 * Zero browser DOM, Web Stream, or Node built-in dependencies — runs identically
 * in browsers, Web Workers, and Vitest.
 */

const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67,
  83, 99, 115, 131, 163, 195, 227, 258,
] as const

const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5,
  5, 5, 0,
] as const

const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769,
  1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
] as const

const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11,
  11, 12, 12, 13, 13,
] as const

const CODE_LENGTH_ORDER = [
  16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
] as const

const MAX_BITS = 15

interface HuffmanTree {
  left: Int32Array
  right: Int32Array
  symbol: Int32Array
}

function buildHuffmanTree(lengths: readonly number[]): HuffmanTree {
  const blCount = new Int32Array(MAX_BITS + 1)
  let maxLen = 0
  let symbolCount = 0

  for (let i = 0; i < lengths.length; i += 1) {
    const len = lengths[i] ?? 0
    if (len < 0 || len > MAX_BITS) {
      throw new Error(`Invalid Huffman code length: ${len}`)
    }
    if (len > 0) {
      blCount[len] = (blCount[len] ?? 0) + 1
      if (len > maxLen) maxLen = len
      symbolCount += 1
    }
  }

  // Max nodes in a binary trie for up to `symbolCount` leaves of depth <= 15
  const capacity = Math.max(4, symbolCount * MAX_BITS + 2)
  const left = new Int32Array(capacity).fill(-1)
  const right = new Int32Array(capacity).fill(-1)
  const symbol = new Int32Array(capacity).fill(-1)

  if (maxLen === 0) {
    return { left, right, symbol }
  }

  const nextCode = new Int32Array(MAX_BITS + 1)
  let code = 0
  for (let bits = 1; bits <= maxLen; bits += 1) {
    code = (code + (blCount[bits - 1] ?? 0)) << 1
    nextCode[bits] = code
  }

  let nextNode = 1
  for (let sym = 0; sym < lengths.length; sym += 1) {
    const len = lengths[sym] ?? 0
    if (len === 0) continue

    const symCode = nextCode[len] ?? 0
    nextCode[len] = symCode + 1

    let node = 0
    for (let bitIdx = len - 1; bitIdx >= 0; bitIdx -= 1) {
      const bit = (symCode >>> bitIdx) & 1
      if (bit === 0) {
        let child = left[node]!
        if (child === -1) {
          child = nextNode++
          left[node] = child
        }
        node = child
      } else {
        let child = right[node]!
        if (child === -1) {
          child = nextNode++
          right[node] = child
        }
        node = child
      }
    }
    symbol[node] = sym
  }

  return { left, right, symbol }
}

const FIXED_LIT_LEN_TREE: HuffmanTree = (() => {
  const lengths = new Array<number>(288)
  for (let i = 0; i <= 143; i += 1) lengths[i] = 8
  for (let i = 144; i <= 255; i += 1) lengths[i] = 9
  for (let i = 256; i <= 279; i += 1) lengths[i] = 7
  for (let i = 280; i <= 287; i += 1) lengths[i] = 8
  return buildHuffmanTree(lengths)
})()

const FIXED_DIST_TREE: HuffmanTree = (() => {
  const lengths = new Array<number>(32).fill(5)
  return buildHuffmanTree(lengths)
})()

class BitReader {
  private readonly data: Uint8Array
  private byteOffset: number
  private bitBuffer = 0
  private bitCount = 0

  constructor(data: Uint8Array, startOffset = 0) {
    this.data = data
    this.byteOffset = startOffset
  }

  readBit(): number {
    if (this.bitCount === 0) {
      if (this.byteOffset >= this.data.length) {
        throw new Error('Unexpected end of DEFLATE stream')
      }
      this.bitBuffer = this.data[this.byteOffset++]!
      this.bitCount = 8
    }
    const bit = this.bitBuffer & 1
    this.bitBuffer >>>= 1
    this.bitCount -= 1
    return bit
  }

  readBits(count: number): number {
    let value = 0
    let shift = 0
    while (shift < count) {
      if (this.bitCount === 0) {
        if (this.byteOffset >= this.data.length) {
          throw new Error('Unexpected end of DEFLATE stream')
        }
        this.bitBuffer = this.data[this.byteOffset++]!
        this.bitCount = 8
      }
      const take = Math.min(count - shift, this.bitCount)
      const mask = (1 << take) - 1
      value |= (this.bitBuffer & mask) << shift
      this.bitBuffer >>>= take
      this.bitCount -= take
      shift += take
    }
    return value
  }

  alignToByte(): void {
    this.bitBuffer = 0
    this.bitCount = 0
  }

  readUint16LE(): number {
    this.alignToByte()
    if (this.byteOffset + 2 > this.data.length) {
      throw new Error('Unexpected end of stored DEFLATE block header')
    }
    const lo = this.data[this.byteOffset++]!
    const hi = this.data[this.byteOffset++]!
    return lo | (hi << 8)
  }

  readBytes(length: number): Uint8Array {
    this.alignToByte()
    if (this.byteOffset + length > this.data.length) {
      throw new Error('Unexpected end of stored DEFLATE block payload')
    }
    const slice = this.data.subarray(this.byteOffset, this.byteOffset + length)
    this.byteOffset += length
    return slice
  }

  decodeSymbol(tree: HuffmanTree): number {
    let node = 0
    while (node !== -1) {
      const sym = tree.symbol[node]!
      if (sym !== -1) return sym
      const bit = this.readBit()
      node = bit === 0 ? tree.left[node]! : tree.right[node]!
    }
    throw new Error('Invalid Huffman code in DEFLATE stream')
  }
}

class OutputBuffer {
  private buf: Uint8Array
  private pos = 0

  constructor(initialCapacity = 1024) {
    this.buf = new Uint8Array(initialCapacity)
  }

  private ensure(extra: number): void {
    const needed = this.pos + extra
    if (needed <= this.buf.length) return
    let nextLen = this.buf.length * 2
    while (nextLen < needed) {
      nextLen *= 2
    }
    const next = new Uint8Array(nextLen)
    next.set(this.buf.subarray(0, this.pos))
    this.buf = next
  }

  pushByte(byte: number): void {
    this.ensure(1)
    this.buf[this.pos++] = byte
  }

  pushBytes(bytes: Uint8Array): void {
    this.ensure(bytes.length)
    this.buf.set(bytes, this.pos)
    this.pos += bytes.length
  }

  copyFromDistance(distance: number, length: number): void {
    if (distance <= 0 || distance > this.pos) {
      throw new Error(`Invalid LZ77 back-reference distance: ${distance}`)
    }
    this.ensure(length)
    let src = this.pos - distance
    for (let i = 0; i < length; i += 1) {
      this.buf[this.pos++] = this.buf[src++]!
    }
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.pos)
  }
}

function readDynamicTrees(reader: BitReader): {
  litLenTree: HuffmanTree
  distTree: HuffmanTree
} {
  const hlit = reader.readBits(5) + 257
  const hdist = reader.readBits(5) + 1
  const hclen = reader.readBits(4) + 4

  const codeLenLengths = new Array<number>(19).fill(0)
  for (let i = 0; i < hclen; i += 1) {
    const idx = CODE_LENGTH_ORDER[i]!
    codeLenLengths[idx] = reader.readBits(3)
  }

  const codeLenTree = buildHuffmanTree(codeLenLengths)
  const totalCodes = hlit + hdist
  const allLengths = new Array<number>(totalCodes).fill(0)

  let i = 0
  while (i < totalCodes) {
    const sym = reader.decodeSymbol(codeLenTree)
    if (sym <= 15) {
      allLengths[i++] = sym
    } else if (sym === 16) {
      if (i === 0) {
        throw new Error('Invalid DEFLATE repeat code at start of code lengths')
      }
      const repeat = 3 + reader.readBits(2)
      const prev = allLengths[i - 1]!
      for (let r = 0; r < repeat && i < totalCodes; r += 1) {
        allLengths[i++] = prev
      }
    } else if (sym === 17) {
      const repeat = 3 + reader.readBits(3)
      for (let r = 0; r < repeat && i < totalCodes; r += 1) {
        allLengths[i++] = 0
      }
    } else if (sym === 18) {
      const repeat = 11 + reader.readBits(7)
      for (let r = 0; r < repeat && i < totalCodes; r += 1) {
        allLengths[i++] = 0
      }
    } else {
      throw new Error(`Invalid DEFLATE code-length symbol: ${sym}`)
    }
  }

  return {
    litLenTree: buildHuffmanTree(allLengths.slice(0, hlit)),
    distTree: buildHuffmanTree(allLengths.slice(hlit)),
  }
}

function inflateHuffmanBlock(
  reader: BitReader,
  output: OutputBuffer,
  litLenTree: HuffmanTree,
  distTree: HuffmanTree,
): void {
  while (true) {
    const sym = reader.decodeSymbol(litLenTree)
    if (sym < 256) {
      output.pushByte(sym)
    } else if (sym === 256) {
      return
    } else if (sym <= 285) {
      const lenIndex = sym - 257
      const baseLen = LENGTH_BASE[lenIndex]
      const extraLenBits = LENGTH_EXTRA[lenIndex]
      if (baseLen === undefined || extraLenBits === undefined) {
        throw new Error(`Invalid DEFLATE length symbol: ${sym}`)
      }
      const length =
        baseLen + (extraLenBits > 0 ? reader.readBits(extraLenBits) : 0)

      const distSym = reader.decodeSymbol(distTree)
      const baseDist = DIST_BASE[distSym]
      const extraDistBits = DIST_EXTRA[distSym]
      if (baseDist === undefined || extraDistBits === undefined) {
        throw new Error(`Invalid DEFLATE distance symbol: ${distSym}`)
      }
      const distance =
        baseDist + (extraDistBits > 0 ? reader.readBits(extraDistBits) : 0)

      output.copyFromDistance(distance, length)
    } else {
      throw new Error(`Invalid DEFLATE literal/length symbol: ${sym}`)
    }
  }
}

/**
 * Decompresses raw DEFLATE (RFC 1951) bytes starting at `offset`.
 */
export function inflateRaw(data: Uint8Array, startOffset = 0): Uint8Array {
  const reader = new BitReader(data, startOffset)
  const output = new OutputBuffer(Math.max(1024, data.length * 2))

  let bfinal = 0
  while (bfinal === 0) {
    bfinal = reader.readBit()
    const btype = reader.readBits(2)

    if (btype === 0) {
      const len = reader.readUint16LE()
      const nlen = reader.readUint16LE()
      if ((len ^ 0xffff) !== nlen) {
        throw new Error('Corrupt stored DEFLATE block length checksum')
      }
      if (len > 0) {
        output.pushBytes(reader.readBytes(len))
      }
    } else if (btype === 1) {
      inflateHuffmanBlock(reader, output, FIXED_LIT_LEN_TREE, FIXED_DIST_TREE)
    } else if (btype === 2) {
      const { litLenTree, distTree } = readDynamicTrees(reader)
      inflateHuffmanBlock(reader, output, litLenTree, distTree)
    } else {
      throw new Error(`Reserved DEFLATE block type: ${btype}`)
    }
  }

  return output.toUint8Array()
}

/**
 * Decompresses a zlib-wrapped DEFLATE stream (RFC 1950), used by PNG `iTXt`
 * (when compressionFlag === 1) and `zTXt` chunks.
 */
export function inflateZlib(data: Uint8Array): Uint8Array {
  if (data.length < 6) {
    throw new Error('Invalid zlib stream: too short')
  }
  const cmf = data[0]!
  const flg = data[1]!

  const compressionMethod = cmf & 0x0f
  if (compressionMethod !== 8) {
    throw new Error(`Unsupported zlib compression method: ${compressionMethod}`)
  }
  if (((cmf << 8) + flg) % 31 !== 0) {
    throw new Error('Invalid zlib header checksum')
  }

  const hasPresetDict = (flg & 0x20) !== 0
  const deflateOffset = hasPresetDict ? 6 : 2
  if (deflateOffset >= data.length) {
    throw new Error('Invalid zlib stream: missing DEFLATE payload')
  }

  return inflateRaw(data, deflateOffset)
}
