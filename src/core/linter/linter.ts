import {
  isUnderscoreProtectedTag,
  normalizeTagKey,
  serializeDocument,
} from '../syntax'
import type {
  LintIssue,
  LintReport,
  LintTokenLocation,
  PromptDocument,
  PromptProfile,
  SyntaxOptions,
  ZonePolarity,
} from '../types'
import { estimateClipTokens } from './tokenEstimator'

export interface LintPromptOptions {
  syntaxOptions?: Partial<SyntaxOptions>
  /** Include muted tokens / muted zones in duplicate & polarity checks (default: false). */
  includeMuted?: boolean
  /** Upper soft threshold before warning about unusually high token weight (default: 3.0). */
  maxReasonableWeight?: number
}

const VALID_WEIGHT_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0
  let i = index - 1
  while (i >= 0 && text[i] === '\\') {
    backslashes += 1
    i -= 1
  }
  return backslashes % 2 === 1
}

/**
 * Checks a raw ComfyUI prompt string for purely objective syntax errors:
 * - Unclosed or unmatched `(` / `)` (ignoring escaped `\(` / `\)`)
 * - Unclosed or unmatched `{` / `}` (ignoring escaped `\{` / `\}`)
 * - Empty dynamic choice blocks `{}` or `{|}`
 * - Invalid numeric weights inside `(tag:weight)` (non-positive or malformed number)
 * - Malformed `<lora:...>` blocks
 */
export function lintRawComfySyntax(
  input: string,
  location?: LintTokenLocation,
): LintIssue[] {
  const issues: LintIssue[] = []
  if (!input || !input.trim()) return issues

  const locations = location ? [location] : []
  let issueSeq = 0
  const nextId = (code: string) => {
    issueSeq += 1
    return `${code}_${issueSeq}`
  }

  // 1. Parentheses & Braces balance scan (ignoring escaped chars)
  const parenStack: number[] = []
  const braceStack: number[] = []

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!
    if (isEscapedAt(input, i)) continue

    if (ch === '(') {
      parenStack.push(i)
    } else if (ch === ')') {
      if (parenStack.length === 0) {
        issues.push({
          id: nextId('unmatched_closing_paren'),
          code: 'unmatched_closing_paren',
          severity: 'error',
          message: `存在多余的未匹配右括号 ")"（位置 ${i + 1}）`,
          subject: input.slice(Math.max(0, i - 12), i + 1),
          locations,
        })
      } else {
        const openIdx = parenStack.pop()!
        const inner = input.slice(openIdx + 1, i)
        // Inspect top-level colon inside this balanced paren group for broken weight syntax
        const colonIssue = inspectParenGroupWeight(inner)
        if (colonIssue) {
          issues.push({
            id: nextId('invalid_weight'),
            code: 'invalid_weight',
            severity: 'error',
            message: colonIssue,
            subject: input.slice(openIdx, i + 1),
            locations,
          })
        }
      }
    } else if (ch === '{') {
      braceStack.push(i)
    } else if (ch === '}') {
      if (braceStack.length === 0) {
        issues.push({
          id: nextId('unmatched_closing_brace'),
          code: 'unmatched_closing_brace',
          severity: 'error',
          message: `存在多余的未匹配右花括号 "}"（位置 ${i + 1}）`,
          subject: input.slice(Math.max(0, i - 12), i + 1),
          locations,
        })
      } else {
        const openIdx = braceStack.pop()!
        const inner = input.slice(openIdx + 1, i)
        const nonEmptyChoices = inner
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
        if (nonEmptyChoices.length === 0) {
          issues.push({
            id: nextId('empty_dynamic_block'),
            code: 'empty_dynamic_block',
            severity: 'warning',
            message: '动态抽卡语法块 "{}" 内缺少有效候选分支',
            subject: input.slice(openIdx, i + 1),
            locations,
          })
        }
      }
    }
  }

  for (const openIdx of parenStack) {
    issues.push({
      id: nextId('unclosed_paren'),
      code: 'unclosed_paren',
      severity: 'error',
      message: `存在未闭合的左括号 "("（位置 ${openIdx + 1}）`,
      subject: input.slice(openIdx, Math.min(input.length, openIdx + 20)),
      locations,
    })
  }

  for (const openIdx of braceStack) {
    issues.push({
      id: nextId('unclosed_brace'),
      code: 'unclosed_brace',
      severity: 'error',
      message: `存在未闭合的动态抽卡左花括号 "{"（位置 ${openIdx + 1}）`,
      subject: input.slice(openIdx, Math.min(input.length, openIdx + 20)),
      locations,
    })
  }

  // 2. Malformed <lora:...> check
  const loraStarts = input.matchAll(/<lora:/gi)
  for (const match of loraStarts) {
    const startIdx = match.index ?? 0
    const closeIdx = input.indexOf('>', startIdx)
    if (closeIdx === -1) {
      issues.push({
        id: nextId('malformed_lora'),
        code: 'malformed_lora',
        severity: 'error',
        message: 'LoRA 语法块缺少闭合尖括号 ">"',
        subject: input.slice(startIdx, Math.min(input.length, startIdx + 30)),
        locations,
      })
      continue
    }

    const block = input.slice(startIdx, closeIdx + 1)
    const body = input.slice(startIdx + 6, closeIdx)
    const parts = body.split(':')
    const loraName = parts[0]?.trim() ?? ''
    const weightStr = parts[1]?.trim() ?? ''

    if (!loraName || parts.length < 2 || parts.length > 3 || !VALID_WEIGHT_REGEX.test(weightStr)) {
      issues.push({
        id: nextId('malformed_lora'),
        code: 'malformed_lora',
        severity: 'error',
        message: `LoRA 语法块格式无效："${block}"，应为 <lora:name:weight>`,
        subject: block,
        locations,
      })
    }
  }

  return issues
}

/**
 * Inspects the inner text of a balanced `(...)` group to detect obviously malformed
 * weight suffixes like `(tag:)`, `(tag:0)`, `(tag:-1.2)`, `(tag:1.2.3)`, `(tag:NaN)`.
 * Ignores legitimate non-weight colons like `(re:zero)` where the right side is a word.
 */
function inspectParenGroupWeight(inner: string): string | null {
  let parenDepth = 0
  let braceDepth = 0
  let escapedParenDepth = 0
  let lastColonIdx = -1

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]!
    const escaped = isEscapedAt(inner, i)

    if (escaped) {
      if (ch === '(') escapedParenDepth += 1
      else if (ch === ')' && escapedParenDepth > 0) escapedParenDepth -= 1
      continue
    }

    if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1
    else if (ch === '{') braceDepth += 1
    else if (ch === '}' && braceDepth > 0) braceDepth -= 1
    else if (
      ch === ':' &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      escapedParenDepth === 0
    ) {
      lastColonIdx = i
    }
  }

  if (lastColonIdx === -1) return null

  const left = inner.slice(0, lastColonIdx).trim()
  const right = inner.slice(lastColonIdx + 1).trim()

  // Ignore pure emoticons like `:d`, `:p`, `:3`, `:o` where left side is empty
  if (!left) return null

  // Trailing colon with missing weight: `(masterpiece:)`
  if (right === '') {
    return `权重语法缺少数值："(${inner})"`
  }

  // Valid number -> check numeric range (> 0)
  if (VALID_WEIGHT_REGEX.test(right)) {
    const num = Number(right)
    if (!Number.isFinite(num) || num <= 0) {
      return `权重值必须为大于 0 的有限数值，当前为 ${right}`
    }
    return null
  }

  // Looks like a malformed numeric attempt (e.g. `1.2.3`, `1,2`, `1.2x`, `NaN`, `Infinity`)
  if (/^[+-]?\d|^(?:nan|infinity)$/i.test(right)) {
    return `非法权重数值："${right}"`
  }

  return null
}

/**
 * Pure static prompt linter for structured `PromptDocument`s.
 * Objective checks ONLY (no subjective style/parameter preaching):
 * 1. Duplicate tags across/within zones of the same polarity
 * 2. Positive vs. Negative identical-tag conflict
 * 3. Token-level syntax & weight validity (unbalanced parens/braces, invalid weight, empty dynamic, malformed LoRA)
 * 4. CLIP 75-Token chunk boundary estimation for Positive and Negative outputs
 */
export function lintPromptDocument<TZoneId extends string>(
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  options?: LintPromptOptions,
): LintReport {
  const includeMuted = options?.includeMuted ?? false
  const maxReasonableWeight = options?.maxReasonableWeight ?? 3.0
  const whitelist =
    options?.syntaxOptions?.preserveUnderscoreWhitelist ??
    profile.defaultSyntaxOptions.preserveUnderscoreWhitelist

  const issues: LintIssue[] = []
  let issueSeq = 0
  const nextId = (code: string) => {
    issueSeq += 1
    return `${code}_${issueSeq}`
  }

  const positiveTagMap = new Map<string, LintTokenLocation[]>()
  const negativeTagMap = new Map<string, LintTokenLocation[]>()

  const addToMap = (
    map: Map<string, LintTokenLocation[]>,
    key: string,
    loc: LintTokenLocation,
  ) => {
    const list = map.get(key)
    if (list) list.push(loc)
    else map.set(key, [loc])
  }

  const polarityMap = new Map<TZoneId, ZonePolarity>()
  for (const zone of profile.zones) {
    polarityMap.set(zone.id, zone.polarity)
  }

  for (const zoneId of doc.zoneOrder) {
    const track = doc.tracks[zoneId]
    const polarity = polarityMap.get(zoneId)
    if (!track || !polarity) continue

    for (const token of track.items) {
      const isMuted = track.muted || token.muted

      if (token.kind === 'tag') {
        const loc: LintTokenLocation = {
          zoneId,
          tokenId: token.id,
          polarity,
          raw: token.raw,
        }

        // Validate numeric weight on structured token
        if (!Number.isFinite(token.weight) || token.weight <= 0) {
          issues.push({
            id: nextId('invalid_weight'),
            code: 'invalid_weight',
            severity: 'error',
            message: `词条 "${token.raw}" 的权重值无效（${token.weight}），必须大于 0`,
            subject: token.raw,
            locations: [loc],
          })
        } else if (token.weight > maxReasonableWeight) {
          issues.push({
            id: nextId('invalid_weight'),
            code: 'invalid_weight',
            severity: 'warning',
            message: `词条 "${token.raw}" 的权重值（${token.weight}）超出常规范围（>${maxReasonableWeight}）`,
            subject: token.raw,
            locations: [loc],
          })
        }

        // Check unbalanced brackets/braces inside hand-typed raw tag (skipping protected kaomoji like `:)` / `:(`)
        if (!isUnderscoreProtectedTag(token.raw, whitelist)) {
          const rawSyntaxIssues = lintRawComfySyntax(token.raw, loc)
          for (const synIssue of rawSyntaxIssues) {
            issues.push({
              ...synIssue,
              id: nextId(synIssue.code),
            })
          }
        }

        if (isMuted && !includeMuted) continue

        const key = normalizeTagKey(token.raw, whitelist)
        if (!key) continue

        if (polarity === 'positive') {
          addToMap(positiveTagMap, key, loc)
        } else {
          addToMap(negativeTagMap, key, loc)
        }
      } else if (token.kind === 'dynamic') {
        const loc: LintTokenLocation = {
          zoneId,
          tokenId: token.id,
          polarity,
          raw: `{${token.options.map((o) => o.raw).join('|')}}`,
        }

        if (!Number.isFinite(token.weight) || token.weight <= 0) {
          issues.push({
            id: nextId('invalid_weight'),
            code: 'invalid_weight',
            severity: 'error',
            message: `动态抽卡块的权重值无效（${token.weight}），必须大于 0`,
            subject: loc.raw,
            locations: [loc],
          })
        }

        if (!isMuted) {
          const activeOptions = token.options.filter(
            (o) => !o.muted && o.raw.trim().length > 0,
          )
          if (activeOptions.length === 0) {
            issues.push({
              id: nextId('empty_dynamic_block'),
              code: 'empty_dynamic_block',
              severity: 'warning',
              message: '动态抽卡块当前没有启用的有效分支，将不会产生输出',
              subject: loc.raw,
              locations: [loc],
            })
          }
        }
      } else if (token.kind === 'lora') {
        const loc: LintTokenLocation = {
          zoneId,
          tokenId: token.id,
          polarity,
          raw: `<lora:${token.name}:${token.weight}>`,
        }

        if (!token.name.trim()) {
          issues.push({
            id: nextId('malformed_lora'),
            code: 'malformed_lora',
            severity: 'error',
            message: 'LoRA 语法块名称不能为空',
            subject: loc.raw,
            locations: [loc],
          })
        }
        if (!Number.isFinite(token.weight)) {
          issues.push({
            id: nextId('invalid_weight'),
            code: 'invalid_weight',
            severity: 'error',
            message: `LoRA "${token.name}" 的权重值无效（${token.weight}）`,
            subject: loc.raw,
            locations: [loc],
          })
        }
      }
    }
  }

  // 1. Duplicate tags within positive or within negative
  for (const [polarityLabel, tagMap] of [
    ['正面', positiveTagMap],
    ['负面', negativeTagMap],
  ] as const) {
    for (const [key, locs] of tagMap.entries()) {
      if (locs.length > 1) {
        const uniqueZones = new Set(locs.map((l) => l.zoneId))
        const scopeDesc = uniqueZones.size > 1 ? '跨分区重复' : '分区内重复'
        issues.push({
          id: nextId('duplicate_tag'),
          code: 'duplicate_tag',
          severity: 'warning',
          message: `${polarityLabel}提示词中存在${scopeDesc}词条 "${key}"（共 ${locs.length} 处）`,
          subject: key,
          locations: locs,
        })
      }
    }
  }

  // 2. Positive vs Negative identical-tag conflict
  for (const [key, posLocs] of positiveTagMap.entries()) {
    const negLocs = negativeTagMap.get(key)
    if (negLocs && negLocs.length > 0) {
      issues.push({
        id: nextId('polarity_conflict'),
        code: 'polarity_conflict',
        severity: 'warning',
        message: `词条 "${key}" 同时出现在正面与负面提示词中`,
        subject: key,
        locations: [...posLocs, ...negLocs],
      })
    }
  }

  // 3. Token encoder chunk boundary estimation
  const serialized = serializeDocument(doc, profile, options?.syntaxOptions)
  const chunkSize = profile.paramSpec.clipChunkSize
  const encoderLabel = profile.paramSpec.tokenEncoderLabel ?? `CLIP ${chunkSize}`
  const positiveTokens = estimateClipTokens(serialized.positive, chunkSize)
  const negativeTokens = estimateClipTokens(serialized.negative, chunkSize)

  if (positiveTokens.chunkCount > 1) {
    issues.push({
      id: nextId('clip_chunk_boundary'),
      code: 'clip_chunk_boundary',
      severity: 'info',
      message: `正面提示词估算约 ${positiveTokens.estimatedTokens} Tokens，已跨越 ${encoderLabel} 分块边界（共 ${positiveTokens.chunkCount} 块）`,
      subject: 'positive',
      locations: [],
    })
  }

  if (negativeTokens.chunkCount > 1) {
    issues.push({
      id: nextId('clip_chunk_boundary'),
      code: 'clip_chunk_boundary',
      severity: 'info',
      message: `负面提示词估算约 ${negativeTokens.estimatedTokens} Tokens，已跨越 ${encoderLabel} 分块边界（共 ${negativeTokens.chunkCount} 块）`,
      subject: 'negative',
      locations: [],
    })
  }

  let errorCount = 0
  let warningCount = 0
  let infoCount = 0
  for (const issue of issues) {
    if (issue.severity === 'error') errorCount += 1
    else if (issue.severity === 'warning') warningCount += 1
    else infoCount += 1
  }

  return {
    issues,
    errorCount,
    warningCount,
    infoCount,
    positiveTokens,
    negativeTokens,
  }
}
