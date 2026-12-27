import {
  normalizeTagKey,
  type CatalogConflictResult,
  type CatalogTagAvailabilityState,
  type ConflictReason,
  type DanbooruIndexEntry,
  type PromptDocument,
  type PromptProfile,
  type ZoneId,
  type ZonePolarity,
} from '@/core'

export interface CatalogSearchResultItem<TZoneId extends string = ZoneId> {
  entry: DanbooruIndexEntry<TZoneId>
  normalizedKey: string
  targetZoneId: TZoneId
  state: CatalogTagAvailabilityState
  conflictReasons: ConflictReason[]
  score: number
}

export interface CatalogSearchResponse<TZoneId extends string = ZoneId> {
  items: CatalogSearchResultItem<TZoneId>[]
  hiddenSelectedCount: number
  totalMatchedCount: number
}

function normalizeQuery(text: string): string {
  return text.trim().toLowerCase()
}

/**
 * Computes a lightweight fuzzy match score for bilingual Danbooru entries.
 * Returns `0` if no match. Higher score = stronger match.
 */
export function scoreDanbooruEntry<TZoneId extends string = ZoneId>(
  entry: DanbooruIndexEntry<TZoneId>,
  rawQuery: string,
): number {
  const q = normalizeQuery(rawQuery)
  if (!q) return 0

  const qUnderscore = q.replace(/\s+/g, '_')
  const qSpace = q.replace(/_+/g, ' ')
  const tagLower = entry.tag.toLowerCase()
  const tagSpace = tagLower.replace(/_+/g, ' ')
  const zhLower = entry.zh.toLowerCase()

  let matchScore = 0

  // 1. Exact matches (highest priority)
  if (tagLower === qUnderscore || tagSpace === qSpace || zhLower === q) {
    matchScore = 1000
  } else if (
    entry.aliases?.some((a) => a.toLowerCase() === q)
  ) {
    matchScore = 920
  }
  // 2. Prefix matches
  else if (tagLower.startsWith(qUnderscore) || tagSpace.startsWith(qSpace)) {
    matchScore = 760
  } else if (zhLower.startsWith(q)) {
    matchScore = 740
  } else if (
    entry.aliases?.some((a) => a.toLowerCase().startsWith(q))
  ) {
    matchScore = 700
  }
  // 3. Substring matches
  else if (tagLower.includes(qUnderscore) || tagSpace.includes(qSpace)) {
    matchScore = 540
  } else if (zhLower.includes(q)) {
    matchScore = 520
  } else if (
    entry.aliases?.some((a) => a.toLowerCase().includes(q))
  ) {
    matchScore = 480
  }
  // 4. Multi-term token AND match (e.g. "long hair" or "蓝 瞳")
  else {
    const terms = q.split(/[\s_]+/).filter(Boolean)
    if (terms.length > 1) {
      const haystack = `${tagSpace} ${zhLower} ${(entry.aliases ?? []).join(' ').toLowerCase()}`
      const allMatched = terms.every((t) => haystack.includes(t))
      if (allMatched) {
        matchScore = 360
      }
    }
  }

  if (matchScore === 0) return 0

  // Add subtle popularity boost (0..80) so high-frequency tags surface first within equal match tiers
  const freqBoost = Math.min(80, Math.log10(Math.max(10, entry.frequency)) * 11)
  return matchScore + freqBoost
}

/**
 * Searches the offline bilingual Danbooru index and applies the exact same
 * `selected_hidden` + `conflicted_disabled` rules as the curated zone catalog.
 */
export function searchDanbooruCatalog<TZoneId extends string = ZoneId>(
  index: readonly DanbooruIndexEntry<TZoneId>[],
  rawQuery: string,
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  conflictResult: CatalogConflictResult<TZoneId>,
  options?: {
    limit?: number
    zoneFilter?: TZoneId | 'all'
    preserveUnderscoreWhitelist?: readonly string[]
  },
): CatalogSearchResponse<TZoneId> {
  const q = normalizeQuery(rawQuery)
  if (!q) {
    return { items: [], hiddenSelectedCount: 0, totalMatchedCount: 0 }
  }

  const limit = options?.limit ?? 24
  const zoneFilter = options?.zoneFilter ?? 'all'
  const whitelist =
    options?.preserveUnderscoreWhitelist ??
    profile.defaultSyntaxOptions.preserveUnderscoreWhitelist

  // Precompute zone -> polarity and selected keys per polarity (including custom tags)
  const zonePolarityMap = new Map<TZoneId, ZonePolarity>()
  const selectedByPolarity = new Map<ZonePolarity, Set<string>>([
    ['positive', new Set()],
    ['negative', new Set()],
  ])

  for (const zone of profile.zones) {
    zonePolarityMap.set(zone.id, zone.polarity)
    const track = doc.tracks[zone.id]
    if (!track) continue
    const set = selectedByPolarity.get(zone.polarity)!
    for (const item of track.items) {
      if (item.kind !== 'tag') continue
      const key = normalizeTagKey(item.raw, whitelist)
      if (key) set.add(key)
    }
  }

  const matched: CatalogSearchResultItem<TZoneId>[] = []
  let hiddenSelectedCount = 0

  for (const entry of index) {
    if (zoneFilter !== 'all' && entry.zoneHint !== zoneFilter) {
      continue
    }

    const score = scoreDanbooruEntry(entry, q)
    if (score <= 0) continue

    const targetZoneId = entry.zoneHint
    const polarity = zonePolarityMap.get(targetZoneId) ?? 'positive'
    const normalizedKey = normalizeTagKey(entry.tag, whitelist)

    // Rule 1: Already selected in same polarity -> hidden
    if (normalizedKey && selectedByPolarity.get(polarity)?.has(normalizedKey)) {
      hiddenSelectedCount += 1
      continue
    }

    // Rule 2: Inherit conflict state from curated conflict graph in same polarity
    let state: CatalogTagAvailabilityState = 'available'
    let conflictReasons: ConflictReason[] = []

    const curatedStates = normalizedKey
      ? conflictResult.byNormalizedKey.get(normalizedKey)
      : undefined
    if (curatedStates && curatedStates.length > 0) {
      const samePolarityState = curatedStates.find(
        (s) => (zonePolarityMap.get(s.entry.zoneId) ?? 'positive') === polarity,
      )
      if (samePolarityState) {
        if (samePolarityState.state === 'selected_hidden') {
          hiddenSelectedCount += 1
          continue
        }
        if (samePolarityState.state === 'conflicted_disabled') {
          state = 'conflicted_disabled'
          conflictReasons = samePolarityState.conflictReasons
        }
      }
    }

    matched.push({
      entry,
      normalizedKey,
      targetZoneId,
      state,
      conflictReasons,
      score,
    })
  }

  matched.sort((a, b) => {
    // Available items sort slightly ahead of conflicted items only if score gap is small;
    // primary sort is relevance + frequency score
    if (Math.abs(b.score - a.score) > 0.001) {
      return b.score - a.score
    }
    return b.entry.frequency - a.entry.frequency
  })

  return {
    items: matched.slice(0, limit),
    hiddenSelectedCount,
    totalMatchedCount: matched.length + hiddenSelectedCount,
  }
}
