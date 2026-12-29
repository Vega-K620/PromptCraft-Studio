import type {
  BreakTokenItem,
  DynamicOptionItem,
  DynamicTokenItem,
  LoraTokenItem,
  PromptTokenItem,
  TagTokenItem,
} from '../types'
import { unescapeParentheses } from './normalize'

export interface ParsePromptOptions {
  /** Deterministic ID generator (useful for tests or custom UUID strategies). */
  createId?: () => string
}

export interface ParsePromptResult {
  tokens: PromptTokenItem[]
}

const WEIGHT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)$/
const NAI_V4_WEIGHT_REGEX = /^([+-]?(?:\d+\.?\d*|\.\d+))::(.+?)::$/
const INVOKEAI_WEIGHT_REGEX = /^(\(.+\))([+-]?(?:\d+\.?\d*|\.\d+))$/
const SWARM_RANDOM_REGEX = /^<random:(.+)>$/i
const NAI_DYNAMIC_BARS_REGEX = /^\|\|(.+)\|\|$/
const LORA_BLOCK_REGEX =
  /<lora:([^:>]+):([+-]?(?:\d+\.?\d*|\.\d+))(?::[+-]?(?:\d+\.?\d*|\.\d+))?>/gi
const ANGLE_BLOCK_START_REGEX =
  /^<(?:lora|lyco|hypernet|embedding|random):[^>\n\r]+>/i

function roundParsedWeight(weight: number): number {
  return Math.round(weight * 10000) / 10000
}

function createDefaultIdGenerator(): () => string {
  let seq = 0
  return () => {
    seq += 1
    return `tok_${seq}`
  }
}

/**
 * Checks whether the character at `index` is escaped by an odd number of preceding backslashes.
 */
function isEscaped(input: string, index: number): boolean {
  let backslashes = 0
  let i = index - 1
  while (i >= 0 && input[i] === '\\') {
    backslashes += 1
    i -= 1
  }
  return backslashes % 2 === 1
}

/**
 * Splits a prompt string by top-level delimiters (`,` or `\n`), ignoring delimiters
 * inside unescaped `(...)`, `{...}`, or `<...>`.
 */
function splitTopLevelSegments(input: string): string[] {
  const segments: string[] = []
  let current = ''
  let parenDepth = 0
  let braceDepth = 0
  let angleDepth = 0

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!
    const escaped = isEscaped(input, i)

    if (!escaped) {
      if (ch === '(') parenDepth += 1
      else if (ch === ')' && parenDepth > 0) parenDepth -= 1
      else if (ch === '{') braceDepth += 1
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1
      else if (ch === '<' && ANGLE_BLOCK_START_REGEX.test(input.slice(i))) angleDepth += 1
      else if (ch === '>' && angleDepth > 0) angleDepth -= 1
    }

    const isTopLevel = parenDepth === 0 && braceDepth === 0 && angleDepth === 0
    if (isTopLevel && (ch === ',' || ch === '\n' || ch === '\r')) {
      const trimmed = current.trim()
      if (trimmed) {
        segments.push(trimmed)
      }
      current = ''
      continue
    }

    current += ch
  }

  const tail = current.trim()
  if (tail) {
    segments.push(tail)
  }

  return segments
}

/**
 * Returns true if the entire `text` is wrapped in a single matching pair of
 * unescaped outer `(` ... `)` (i.e. opening paren at index 0 closes at the very last char).
 */
function isWrappedBySingleParenPair(text: string): boolean {
  if (text.length < 2 || text[0] !== '(' || text[text.length - 1] !== ')') {
    return false
  }
  if (isEscaped(text, text.length - 1)) {
    return false
  }

  let depth = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (isEscaped(text, i)) continue
    if (ch === '(') {
      depth += 1
    } else if (ch === ')') {
      depth -= 1
      if (depth === 0 && i < text.length - 1) {
        return false
      }
      if (depth < 0) {
        return false
      }
    }
  }

  return depth === 0
}

/**
 * Returns true if the entire `text` is wrapped in a single matching pair of
 * unescaped outer `{` ... `}`.
 */
function isWrappedBySingleBracePair(text: string): boolean {
  if (text.length < 2 || text[0] !== '{' || text[text.length - 1] !== '}') {
    return false
  }
  if (isEscaped(text, text.length - 1)) {
    return false
  }

  let depth = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (isEscaped(text, i)) continue
    if (ch === '{') {
      depth += 1
    } else if (ch === '}') {
      depth -= 1
      if (depth === 0 && i < text.length - 1) {
        return false
      }
      if (depth < 0) {
        return false
      }
    }
  }

  return depth === 0
}

/**
 * Finds the last top-level `:` inside an already unwrapped parenthesized body
 * (ignoring colons inside nested unescaped `(...)`, `{...}`, `<...>`, or
 * inside escaped parentheses `\(...\)`).
 */
function splitWeightColon(inner: string): { content: string; weight: number } | null {
  let parenDepth = 0
  let braceDepth = 0
  let angleDepth = 0
  let escapedParenDepth = 0
  let lastColonIdx = -1

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]!
    const escaped = isEscaped(inner, i)

    if (escaped) {
      if (ch === '(') escapedParenDepth += 1
      else if (ch === ')' && escapedParenDepth > 0) escapedParenDepth -= 1
      continue
    }

    if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1
    else if (ch === '{') braceDepth += 1
    else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    else if (ch === '<' && ANGLE_BLOCK_START_REGEX.test(inner.slice(i))) angleDepth += 1
    else if (ch === '>' && angleDepth > 0) angleDepth -= 1
    else if (
      ch === ':' &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      angleDepth === 0 &&
      escapedParenDepth === 0
    ) {
      lastColonIdx = i
    }
  }

  if (lastColonIdx === -1) return null

  const candidateWeightStr = inner.slice(lastColonIdx + 1).trim()
  if (!WEIGHT_NUMBER_REGEX.test(candidateWeightStr)) {
    return null
  }

  const parsedWeight = Number(candidateWeightStr)
  if (!Number.isFinite(parsedWeight)) {
    return null
  }

  const content = inner.slice(0, lastColonIdx).trim()
  if (!content) return null

  return { content, weight: parsedWeight }
}

/**
 * Splits a dynamic block body (`a|b|c`) by top-level `|`.
 */
function splitDynamicChoices(body: string): string[] {
  const choices: string[] = []
  let current = ''
  let parenDepth = 0
  let braceDepth = 0

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!
    const escaped = isEscaped(body, i)
    if (!escaped) {
      if (ch === '(') parenDepth += 1
      else if (ch === ')' && parenDepth > 0) parenDepth -= 1
      else if (ch === '{') braceDepth += 1
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    }

    if (!escaped && ch === '|' && parenDepth === 0 && braceDepth === 0) {
      choices.push(current.trim())
      current = ''
      continue
    }

    current += ch
  }

  choices.push(current.trim())
  return choices
}

/**
 * Splits out inline `<lora:name:weight>` blocks and standalone `BREAK` keywords
 * that might appear without surrounding commas (e.g. `1girl <lora:foo:0.8>` or `a BREAK b`).
 */
function splitInlineSpecials(segment: string): string[] {
  const results: string[] = []
  let cursor = 0

  // First separate any `<lora:...>` blocks cleanly.
  LORA_BLOCK_REGEX.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = LORA_BLOCK_REGEX.exec(segment)) !== null) {
    const before = segment.slice(cursor, match.index).trim()
    if (before) {
      results.push(...splitInlineBreaks(before))
    }
    results.push(match[0].trim())
    cursor = match.index + match[0].length
  }

  const after = segment.slice(cursor).trim()
  if (after) {
    results.push(...splitInlineBreaks(after))
  }

  return results
}

function splitInlineBreaks(segment: string): string[] {
  // Only split `BREAK` when it is at top-level (not inside `(...)` or `{...}`).
  if (!/\bBREAK\b/.test(segment)) {
    return [segment]
  }

  const parts: string[] = []
  let current = ''
  let parenDepth = 0
  let braceDepth = 0
  let i = 0

  while (i < segment.length) {
    const ch = segment[i]!
    const escaped = isEscaped(segment, i)
    if (!escaped) {
      if (ch === '(') parenDepth += 1
      else if (ch === ')' && parenDepth > 0) parenDepth -= 1
      else if (ch === '{') braceDepth += 1
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    }

    if (
      parenDepth === 0 &&
      braceDepth === 0 &&
      segment.slice(i, i + 5) === 'BREAK'
    ) {
      const prev = i === 0 ? ' ' : segment[i - 1]!
      const next = i + 5 >= segment.length ? ' ' : segment[i + 5]!
      const isBoundaryBefore = /[\s,]/.test(prev)
      const isBoundaryAfter = /[\s,]/.test(next)

      if (isBoundaryBefore && isBoundaryAfter) {
        const before = current.trim()
        if (before) parts.push(before)
        parts.push('BREAK')
        current = ''
        i += 5
        continue
      }
    }

    current += ch
    i += 1
  }

  const tail = current.trim()
  if (tail) parts.push(tail)
  return parts
}

function parseSingleSegment(
  rawSegment: string,
  inheritedWeight: number,
  createId: () => string,
): PromptTokenItem[] {
  const segment = rawSegment.trim()
  if (!segment) return []

  // Exact BREAK keyword
  if (segment === 'BREAK') {
    const item: BreakTokenItem = {
      id: createId(),
      kind: 'break',
      muted: false,
    }
    return [item]
  }

  // Exact <lora:name:weight> block
  LORA_BLOCK_REGEX.lastIndex = 0
  const loraMatch = LORA_BLOCK_REGEX.exec(segment)
  if (loraMatch && loraMatch[0] === segment) {
    const name = (loraMatch[1] ?? '').trim()
    const parsedWeight = Number(loraMatch[2] ?? '1')
    if (name && Number.isFinite(parsedWeight)) {
      const item: LoraTokenItem = {
        id: createId(),
        kind: 'lora',
        name,
        weight: roundParsedWeight(parsedWeight),
        muted: false,
      }
      return [item]
    }
  }

  // InvokeAI Compel numeric weight syntax `(content)1.15`
  const invokeMatch = INVOKEAI_WEIGHT_REGEX.exec(segment)
  if (invokeMatch) {
    const wrappedGroup = invokeMatch[1]!
    const parsedWeight = Number(invokeMatch[2])
    if (isWrappedBySingleParenPair(wrappedGroup) && Number.isFinite(parsedWeight)) {
      const inner = wrappedGroup.slice(1, -1).trim()
      if (inner) {
        const nextWeight = roundParsedWeight(inheritedWeight * parsedWeight)
        const subSegments = splitTopLevelSegments(inner)
        if (subSegments.length > 1) {
          return subSegments.flatMap((sub) =>
            parseSingleSegment(sub, nextWeight, createId),
          )
        }
        return parseSingleSegment(inner, nextWeight, createId)
      }
    }
  }

  // SwarmUI dynamic random macro `<random:a|b|c>` or `<random:a || b>`
  const swarmRandMatch = SWARM_RANDOM_REGEX.exec(segment)
  if (swarmRandMatch) {
    const inner = swarmRandMatch[1]!.replace(/\s*\|\|\s*/g, '|')
    const rawChoices = inner.includes('|')
      ? splitDynamicChoices(inner)
      : splitTopLevelSegments(inner)
    const options: DynamicOptionItem[] = []
    for (const choice of rawChoices) {
      const cleaned = unescapeParentheses(choice).trim().replace(/\s+/g, ' ')
      if (!cleaned) continue
      options.push({ id: createId(), raw: cleaned, muted: false })
    }
    if (options.length > 0) {
      const item: DynamicTokenItem = {
        id: createId(),
        kind: 'dynamic',
        options,
        weight: roundParsedWeight(inheritedWeight),
        muted: false,
      }
      return [item]
    }
  }

  // NovelAI dynamic choice block `||a|b|c||`
  const naiBarsMatch = NAI_DYNAMIC_BARS_REGEX.exec(segment)
  if (naiBarsMatch) {
    const rawChoices = splitDynamicChoices(naiBarsMatch[1]!)
    const options: DynamicOptionItem[] = []
    for (const choice of rawChoices) {
      const cleaned = unescapeParentheses(choice).trim().replace(/\s+/g, ' ')
      if (!cleaned) continue
      options.push({ id: createId(), raw: cleaned, muted: false })
    }
    if (options.length > 0) {
      const item: DynamicTokenItem = {
        id: createId(),
        kind: 'dynamic',
        options,
        weight: roundParsedWeight(inheritedWeight),
        muted: false,
      }
      return [item]
    }
  }

  // Unwrap outer ComfyUI weight parentheses `(content:weight)` or shorthand `(content)`
  if (isWrappedBySingleParenPair(segment)) {
    const inner = segment.slice(1, -1).trim()
    if (!inner) return []

    const split = splitWeightColon(inner)
    if (split) {
      const nextWeight = roundParsedWeight(inheritedWeight * split.weight)
      const subSegments = splitTopLevelSegments(split.content)
      if (subSegments.length > 1) {
        return subSegments.flatMap((sub) =>
          parseSingleSegment(sub, nextWeight, createId),
        )
      }
      return parseSingleSegment(split.content, nextWeight, createId)
    }

    // Shorthand weight parentheses: each nesting level multiplies by 1.1
    const nextWeight = roundParsedWeight(inheritedWeight * 1.1)
    const subSegments = splitTopLevelSegments(inner)
    if (subSegments.length > 1) {
      return subSegments.flatMap((sub) =>
        parseSingleSegment(sub, nextWeight, createId),
      )
    }
    return parseSingleSegment(inner, nextWeight, createId)
  }

  // ComfyUI dynamic choice block `{a|b|c}`
  if (isWrappedBySingleBracePair(segment)) {
    const inner = segment.slice(1, -1)
    const rawChoices = splitDynamicChoices(inner)
    const options: DynamicOptionItem[] = []
    for (const choice of rawChoices) {
      const cleaned = unescapeParentheses(choice).trim().replace(/\s+/g, ' ')
      if (!cleaned) continue
      options.push({
        id: createId(),
        raw: cleaned,
        muted: false,
      })
    }

    if (options.length === 0) return []

    const item: DynamicTokenItem = {
      id: createId(),
      kind: 'dynamic',
      options,
      weight: roundParsedWeight(inheritedWeight),
      muted: false,
    }
    return [item]
  }

  // Check if unwrapping wasn't applicable, maybe segment has inline LoRA or BREAK
  const inlineParts = splitInlineSpecials(segment)
  if (inlineParts.length > 1) {
    return inlineParts.flatMap((part) =>
      parseSingleSegment(part, inheritedWeight, createId),
    )
  }

  // NovelAI v4 numeric weight syntax `1.2::tag::` or `1.2::tag1, tag2::`
  const naiMatch = NAI_V4_WEIGHT_REGEX.exec(segment)
  if (naiMatch) {
    const parsedWeight = Number(naiMatch[1])
    const innerContent = (naiMatch[2] ?? '').trim()
    if (Number.isFinite(parsedWeight) && innerContent) {
      const nextWeight = roundParsedWeight(inheritedWeight * parsedWeight)
      const subSegments = splitTopLevelSegments(innerContent)
      if (subSegments.length > 1) {
        return subSegments.flatMap((sub) =>
          parseSingleSegment(sub, nextWeight, createId),
        )
      }
      return parseSingleSegment(innerContent, nextWeight, createId)
    }
  }

  // Standard tag token
  const cleanedRaw = unescapeParentheses(segment).trim().replace(/\s+/g, ' ')
  if (!cleanedRaw) return []

  const tagItem: TagTokenItem = {
    id: createId(),
    kind: 'tag',
    raw: cleanedRaw,
    weight: roundParsedWeight(inheritedWeight),
    muted: false,
  }
  return [tagItem]
}

/**
 * Parses a ComfyUI prompt string into structured `PromptTokenItem[]`.
 * Supports:
 * - Escaped internal parentheses (`rem_\(re:zero\)`, `rem \(re:zero\)`)
 * - Weighted tags (`(tag:1.15)`), shorthand `(tag)` (1.1x), and nested `((tag))` (1.1^n)
 * - Weighted multi-tag groups (`(masterpiece, best quality:1.2)`)
 * - Dynamic choices (`{a|b|c}`, `({a|b}:1.2)`)
 * - `BREAK` separators and `<lora:name:weight>` blocks
 */
export function parseComfyPrompt(
  input: string,
  options?: ParsePromptOptions,
): ParsePromptResult {
  const createId = options?.createId ?? createDefaultIdGenerator()
  if (!input || !input.trim()) {
    return { tokens: [] }
  }

  const topSegments = splitTopLevelSegments(input)
  const tokens: PromptTokenItem[] = []

  for (const segment of topSegments) {
    const inlineParts = splitInlineSpecials(segment)
    for (const part of inlineParts) {
      tokens.push(...parseSingleSegment(part, 1, createId))
    }
  }

  return { tokens }
}
