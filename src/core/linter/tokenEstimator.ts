import type { ClipChunkBreakdown, ClipTokenEstimate } from '../types'

const DEFAULT_CLIP_CHUNK_SIZE = 75
const LORA_STRIP_REGEX = /<lora:[^>]+>/gi
const WEIGHT_SUFFIX_REGEX = /:([+-]?(?:\d+\.?\d*|\.\d+))(?=\))/g
const CJK_CHAR_REGEX = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/

/**
 * Replaces dynamic choice blocks `{a|b|c}` with their longest branch so CLIP
 * token estimation reflects worst-case chunk consumption.
 */
function expandDynamicBlocksToWorstCase(input: string): string {
  let result = ''
  let i = 0

  while (i < input.length) {
    const ch = input[i]!
    const prevEscaped = i > 0 && input[i - 1] === '\\'

    if (ch === '{' && !prevEscaped) {
      let depth = 1
      let j = i + 1
      while (j < input.length && depth > 0) {
        const cj = input[j]!
        const esc = input[j - 1] === '\\'
        if (!esc) {
          if (cj === '{') depth += 1
          else if (cj === '}') depth -= 1
        }
        j += 1
      }

      if (depth === 0) {
        const inner = input.slice(i + 1, j - 1)
        const branches = inner.split('|')
        let longestBranch = ''
        let longestEstimate = -1
        for (const branch of branches) {
          const est = countSegmentTokens(branch)
          if (est > longestEstimate) {
            longestEstimate = est
            longestBranch = branch
          }
        }
        result += longestBranch
        i = j
        continue
      }
    }

    result += ch
    i += 1
  }

  return result
}

/**
 * Estimates CLIP BPE tokens for a single continuous text segment (without BREAK).
 * Strips ComfyUI weight syntax `(...)` and `:weight` while keeping escaped literal parens.
 */
function countSegmentTokens(segment: string): number {
  if (!segment.trim()) return 0

  // 1. Strip LoRA blocks (consumed by loader, not encoded by CLIP)
  let cleaned = segment.replace(LORA_STRIP_REGEX, ' ')

  // 2. Replace escaped parentheses with placeholders so they count as 1 literal token each
  cleaned = cleaned.replace(/\\\(/g, ' \uE000 ').replace(/\\\)/g, ' \uE001 ')

  // 3. Strip ComfyUI weight suffixes `:1.15` before unescaped `)` and remove unescaped `(` / `)`
  cleaned = cleaned.replace(WEIGHT_SUFFIX_REGEX, '')
  cleaned = cleaned.replace(/[()]/g, ' ')

  // 4. Tokenize into CLIP-like BPE units
  let count = 0
  let i = 0

  while (i < cleaned.length) {
    const ch = cleaned[i]!

    if (/\s/.test(ch)) {
      i += 1
      continue
    }

    // Escaped parenthesis placeholder
    if (ch === '\uE000' || ch === '\uE001') {
      count += 1
      i += 1
      continue
    }

    // CJK characters typically expand into ~2 UTF-8 BPE tokens in CLIP
    if (CJK_CHAR_REGEX.test(ch)) {
      count += 2
      i += 1
      continue
    }

    // Alphabetic run
    if (/[a-zA-Z]/.test(ch)) {
      let j = i + 1
      while (j < cleaned.length && /[a-zA-Z]/.test(cleaned[j]!)) {
        j += 1
      }
      const wordLen = j - i
      // Common short words are 1 BPE token; longer words typically split ~every 7 chars
      count += 1 + Math.floor((wordLen - 1) / 7)
      i = j
      continue
    }

    // Numeric run (digits generally split every 1-3 chars in CLIP)
    if (/[0-9]/.test(ch)) {
      let j = i + 1
      while (j < cleaned.length && /[0-9]/.test(cleaned[j]!)) {
        j += 1
      }
      const numLen = j - i
      count += Math.ceil(numLen / 3)
      i = j
      continue
    }

    // Underscore / punctuation / symbol
    count += 1
    i += 1
  }

  return count
}

/**
 * Estimates CLIP 75-Token chunk usage for a ComfyUI prompt string.
 * Supports `BREAK` chunk padding (each `BREAK` advances to the next 75-token boundary).
 */
export function estimateClipTokens(
  promptText: string,
  chunkSize = DEFAULT_CLIP_CHUNK_SIZE,
): ClipTokenEstimate {
  const safeChunkSize = Math.max(1, Math.floor(chunkSize))
  const trimmed = promptText.trim()

  if (!trimmed) {
    return {
      estimatedTokens: 0,
      chunkSize: safeChunkSize,
      chunkCount: 0,
      remainingInCurrentChunk: safeChunkSize,
      currentChunkUtilization: 0,
      chunks: [],
    }
  }

  const expanded = expandDynamicBlocksToWorstCase(trimmed)
  // Split by standalone BREAK markers (commas optional around BREAK)
  const breakSegments = expanded
    .split(/(?:^|[\s,])BREAK(?:$|[\s,])/g)
    .map((s) => s.trim())

  let totalTokens = 0
  let hasAnyContent = false

  for (let idx = 0; idx < breakSegments.length; idx += 1) {
    const seg = breakSegments[idx]!
    const segTokens = countSegmentTokens(seg)

    if (idx > 0 && hasAnyContent && segTokens > 0) {
      // BREAK pads the previous chunk up to the next multiple of chunkSize
      const remainder = totalTokens % safeChunkSize
      if (remainder !== 0) {
        totalTokens += safeChunkSize - remainder
      }
    }

    if (segTokens > 0) {
      totalTokens += segTokens
      hasAnyContent = true
    }
  }

  if (totalTokens === 0) {
    return {
      estimatedTokens: 0,
      chunkSize: safeChunkSize,
      chunkCount: 0,
      remainingInCurrentChunk: safeChunkSize,
      currentChunkUtilization: 0,
      chunks: [],
    }
  }

  const chunkCount = Math.ceil(totalTokens / safeChunkSize)
  const chunks: ClipChunkBreakdown[] = []

  let remaining = totalTokens
  for (let c = 1; c <= chunkCount; c += 1) {
    const used = Math.min(safeChunkSize, remaining)
    chunks.push({
      chunkIndex: c,
      tokensUsed: used,
      chunkCapacity: safeChunkSize,
    })
    remaining -= used
  }

  const lastChunkUsed = chunks[chunks.length - 1]!.tokensUsed
  const remainingInCurrentChunk = safeChunkSize - lastChunkUsed
  const currentChunkUtilization =
    Math.round((lastChunkUsed / safeChunkSize) * 1000) / 1000

  return {
    estimatedTokens: totalTokens,
    chunkSize: safeChunkSize,
    chunkCount,
    remainingInCurrentChunk,
    currentChunkUtilization,
    chunks,
  }
}
