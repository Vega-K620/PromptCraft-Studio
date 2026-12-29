import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  type ArtistPrefixMode,
  type DynamicSyntaxMode,
  type PromptDocument,
  type PromptProfile,
  type PromptTokenItem,
  type SyntaxOptions,
  type WeightSyntaxMode,
} from '../types'
import { formatTagText, formatWeight, isDefaultWeight } from './normalize'

export interface SerializedPromptOutput<TZoneId extends string = string> {
  positive: string
  negative: string
  zones: Record<TZoneId, string>
}

export function resolveSyntaxOptions(
  options?: Partial<SyntaxOptions>,
): SyntaxOptions {
  return {
    ...DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
    ...options,
  }
}

const SENTENCE_TERMINATOR_REGEX = /[.!?。！？]$/

function applyWeightSyntax(
  body: string,
  weight: number,
  mode: WeightSyntaxMode,
): string {
  if (mode === 'none' || isDefaultWeight(weight)) {
    return body
  }
  if (mode === 'invokeai') {
    return `(${body})${formatWeight(weight)}`
  }
  if (mode === 'nai-v4') {
    return `${formatWeight(weight)}::${body}::`
  }
  if (mode === 'nai-braces') {
    const steps = Math.max(-10, Math.min(10, Math.round((weight - 1.0) / 0.05)))
    if (steps === 0) return body
    if (steps > 0) {
      return `${'{'.repeat(steps)}${body}${'}'.repeat(steps)}`
    }
    const n = -steps
    return `${'['.repeat(n)}${body}${']'.repeat(n)}`
  }
  return `(${body}:${formatWeight(weight)})`
}

function formatDynamicBody(
  activeParts: readonly string[],
  mode: DynamicSyntaxMode,
  simplifySingle: boolean,
): string {
  if (mode === 'plain-first') {
    return activeParts[0]!
  }
  if (activeParts.length === 1 && simplifySingle) {
    return activeParts[0]!
  }
  if (mode === 'swarm-random') {
    return `<random:${activeParts.join('|')}>`
  }
  if (mode === 'nai-bars') {
    return `||${activeParts.join('|')}||`
  }
  return `{${activeParts.join('|')}}`
}

function applyArtistPrefixIfTagged(
  formatted: string,
  mode: ArtistPrefixMode,
): string {
  const trimmed = formatted.trim()
  const hasAt = trimmed.startsWith('@')
  const hasArtistColon = /^artist:\s*/i.test(trimmed)
  if (!hasAt && !hasArtistColon) {
    return trimmed
  }
  const base = hasAt
    ? trimmed.slice(1).trim()
    : trimmed.replace(/^artist:\s*/i, '').trim()
  if (!base) return trimmed
  if (mode === 'at') return `@${base}`
  if (mode === 'artist_colon') return `artist:${base}`
  return base
}

function joinPromptParts(
  parts: readonly string[],
  separator: string,
  naturalLanguageJoin: boolean,
): string {
  if (parts.length === 0) return ''
  if (!naturalLanguageJoin) {
    return parts.join(separator)
  }
  let out = parts[0]!
  for (let i = 1; i < parts.length; i += 1) {
    const prev = out.trimEnd()
    const next = parts[i]!
    if (SENTENCE_TERMINATOR_REGEX.test(prev)) {
      out = `${prev} ${next}`
    } else {
      out = `${prev}${separator}${next}`
    }
  }
  return out
}

/**
 * Serializes a single prompt token into the configured syntax dialect.
 * Returns `null` when muted, disabled by syntax options, or empty.
 */
export function serializeToken(
  token: PromptTokenItem,
  options?: Partial<SyntaxOptions>,
  zoneContext?: { isArtistZone?: boolean },
): string | null {
  if (token.muted) return null
  const opts = resolveSyntaxOptions(options)
  const weightMode: WeightSyntaxMode = opts.weightSyntax ?? 'comfy'
  const dynamicMode: DynamicSyntaxMode = opts.dynamicSyntax ?? 'braces'
  const artistMode: ArtistPrefixMode = opts.artistPrefixMode ?? 'none'

  switch (token.kind) {
    case 'tag': {
      let formatted = formatTagText(token.raw, opts)
      if (!formatted) return null
      if (zoneContext?.isArtistZone) {
        formatted = applyArtistPrefixIfTagged(formatted, artistMode)
      }
      return applyWeightSyntax(formatted, token.weight, weightMode)
    }

    case 'dynamic': {
      const activeParts: string[] = []
      for (const option of token.options) {
        if (option.muted) continue
        const formatted = formatTagText(option.raw, opts)
        if (formatted) {
          activeParts.push(formatted)
        }
      }
      if (activeParts.length === 0) return null

      const body = formatDynamicBody(
        activeParts,
        dynamicMode,
        opts.simplifySingleDynamicOption,
      )

      return applyWeightSyntax(body, token.weight, weightMode)
    }

    case 'break': {
      if (!opts.enableBreak) return null
      return 'BREAK'
    }

    case 'lora': {
      if (!opts.enableLora) return null
      const name = token.name.trim()
      if (!name) return null
      return `<lora:${name}:${formatWeight(token.weight)}>`
    }
  }
}

/**
 * Serializes an ordered list of prompt tokens into a single prompt string.
 */
export function serializeTokens(
  tokens: readonly PromptTokenItem[],
  options?: Partial<SyntaxOptions>,
  zoneContext?: { isArtistZone?: boolean },
): string {
  const opts = resolveSyntaxOptions(options)
  const parts: string[] = []
  for (const token of tokens) {
    const serialized = serializeToken(token, opts, zoneContext)
    if (serialized) {
      parts.push(serialized)
    }
  }
  return joinPromptParts(parts, opts.separator, Boolean(opts.naturalLanguageJoin))
}

/**
 * Serializes a single zone from a PromptDocument (for multi-CLIP workflows).
 * Returns an empty string if the zone does not exist or is whole-zone muted.
 */
export function serializeZone<TZoneId extends string>(
  doc: PromptDocument<TZoneId>,
  zoneId: TZoneId,
  options?: Partial<SyntaxOptions>,
): string {
  const track = doc.tracks[zoneId]
  if (!track || track.muted) return ''
  return serializeTokens(track.items, options, {
    isArtistZone: zoneId === 'artist_style',
  })
}

/**
 * Serializes the entire PromptDocument into:
 * - Full combined `positive` string (following `doc.zoneOrder`)
 * - Full combined `negative` string (following `doc.zoneOrder`)
 * - Individual per-zone strings keyed by `ZoneId`
 */
export function serializeDocument<TZoneId extends string>(
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  options?: Partial<SyntaxOptions>,
): SerializedPromptOutput<TZoneId> {
  const opts = resolveSyntaxOptions({
    ...profile.defaultSyntaxOptions,
    ...options,
  })

  const polarityMap = new Map<TZoneId, 'positive' | 'negative'>()
  for (const zone of profile.zones) {
    polarityMap.set(zone.id, zone.polarity)
  }

  const zones = {} as Record<TZoneId, string>
  const positiveParts: string[] = []
  const negativeParts: string[] = []

  // Ensure every profile zone has an entry in `zones`, respecting `doc.zoneOrder` first.
  const orderedIds: TZoneId[] = [...doc.zoneOrder]
  for (const zone of profile.zones) {
    if (!orderedIds.includes(zone.id)) {
      orderedIds.push(zone.id)
    }
  }

  for (const zoneId of orderedIds) {
    const text = serializeZone(doc, zoneId, opts)
    zones[zoneId] = text
    if (!text) continue

    const polarity = polarityMap.get(zoneId)
    if (polarity === 'negative') {
      negativeParts.push(text)
    } else if (polarity === 'positive') {
      positiveParts.push(text)
    }
  }

  const nlJoin = Boolean(opts.naturalLanguageJoin)
  return {
    positive: joinPromptParts(positiveParts, opts.separator, nlJoin),
    negative: joinPromptParts(negativeParts, opts.separator, nlJoin),
    zones,
  }
}
