import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  type PromptDocument,
  type PromptProfile,
  type PromptTokenItem,
  type SyntaxOptions,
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

/**
 * Serializes a single prompt token into ComfyUI syntax.
 * Returns `null` when muted, disabled by syntax options, or empty.
 */
export function serializeToken(
  token: PromptTokenItem,
  options?: Partial<SyntaxOptions>,
): string | null {
  if (token.muted) return null
  const opts = resolveSyntaxOptions(options)

  switch (token.kind) {
    case 'tag': {
      const formatted = formatTagText(token.raw, opts)
      if (!formatted) return null
      if (isDefaultWeight(token.weight)) {
        return formatted
      }
      return `(${formatted}:${formatWeight(token.weight)})`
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

      const body =
        activeParts.length === 1 && opts.simplifySingleDynamicOption
          ? activeParts[0]!
          : `{${activeParts.join('|')}}`

      if (isDefaultWeight(token.weight)) {
        return body
      }
      return `(${body}:${formatWeight(token.weight)})`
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
 * Serializes an ordered list of prompt tokens into a single ComfyUI prompt string.
 */
export function serializeTokens(
  tokens: readonly PromptTokenItem[],
  options?: Partial<SyntaxOptions>,
): string {
  const opts = resolveSyntaxOptions(options)
  const parts: string[] = []
  for (const token of tokens) {
    const serialized = serializeToken(token, opts)
    if (serialized) {
      parts.push(serialized)
    }
  }
  return parts.join(opts.separator)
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
  return serializeTokens(track.items, options)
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

  return {
    positive: positiveParts.join(opts.separator),
    negative: negativeParts.join(opts.separator),
    zones,
  }
}
