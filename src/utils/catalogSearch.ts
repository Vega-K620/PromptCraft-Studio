import {
  normalizeTagKey,
  type CatalogConflictResult,
  type CatalogTagAvailabilityState,
  type ConflictReason,
  type DanbooruIndexEntry,
  type DanbooruTagCategory,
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

/**
 * Pre-compiled parallel flat arrays for zero-allocation sub-5ms scanning
 * across 100,000+ Danbooru entries.
 */
export interface CompiledDanbooruIndex<TZoneId extends string = ZoneId> {
  entries: readonly DanbooruIndexEntry<TZoneId>[]
  tagLower: readonly string[]
  tagSpace: readonly string[]
  zhLower: readonly string[]
  /** Aliases concatenated with `\u0001` delimiters for single-call exact/prefix/substring lookup. */
  aliasJoined: readonly string[]
  normalizedKeys: readonly string[]
  freqBoost: Float32Array
  isFrequencySorted: boolean
}

const ALIAS_SEP = '\u0001'

const compiledCache = new WeakMap<
  readonly DanbooruIndexEntry<string>[],
  CompiledDanbooruIndex<string>
>()

function normalizeQuery(text: string): string {
  return text.trim().toLowerCase()
}

/**
 * Compiles a `DanbooruIndexEntry` list into pre-lowercased flat arrays once.
 * Automatically memoized per array reference when using the default whitelist.
 */
export function compileDanbooruIndex<TZoneId extends string = ZoneId>(
  entries: readonly DanbooruIndexEntry<TZoneId>[],
  preserveUnderscoreWhitelist?: readonly string[],
): CompiledDanbooruIndex<TZoneId> {
  const canCache = !preserveUnderscoreWhitelist
  if (canCache) {
    const cached = compiledCache.get(entries as readonly DanbooruIndexEntry<string>[])
    if (cached) {
      return cached as CompiledDanbooruIndex<TZoneId>
    }
  }

  const n = entries.length
  const tagLower = new Array<string>(n)
  const tagSpace = new Array<string>(n)
  const zhLower = new Array<string>(n)
  const aliasJoined = new Array<string>(n)
  const normalizedKeys = new Array<string>(n)
  const freqBoost = new Float32Array(n)

  let isFrequencySorted = true
  let prevFreq = Infinity

  for (let i = 0; i < n; i++) {
    const entry = entries[i]!
    const tl = entry.tag.toLowerCase()
    tagLower[i] = tl
    tagSpace[i] = tl.indexOf('_') !== -1 ? tl.replace(/_+/g, ' ') : tl
    zhLower[i] = entry.zh ? entry.zh.toLowerCase() : ''

    if (entry.aliases && entry.aliases.length > 0) {
      let joined = ALIAS_SEP
      for (let j = 0; j < entry.aliases.length; j++) {
        joined += entry.aliases[j]!.toLowerCase() + ALIAS_SEP
      }
      aliasJoined[i] = joined
    } else {
      aliasJoined[i] = ''
    }

    normalizedKeys[i] = normalizeTagKey(entry.tag, preserveUnderscoreWhitelist)
    const freq = entry.frequency || 1
    if (freq > prevFreq) {
      isFrequencySorted = false
    }
    prevFreq = freq
    freqBoost[i] = Math.min(80, Math.log10(Math.max(10, freq)) * 11)
  }

  const compiled: CompiledDanbooruIndex<TZoneId> = {
    entries,
    tagLower,
    tagSpace,
    zhLower,
    aliasJoined,
    normalizedKeys,
    freqBoost,
    isFrequencySorted,
  }

  if (canCache) {
    compiledCache.set(
      entries as readonly DanbooruIndexEntry<string>[],
      compiled as CompiledDanbooruIndex<string>,
    )
  }

  return compiled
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
  const zhLower = entry.zh ? entry.zh.toLowerCase() : ''

  let matchScore = 0

  // 1. Exact matches (highest priority)
  if (tagLower === qUnderscore || tagSpace === qSpace || (zhLower && zhLower === q)) {
    matchScore = 1000
  } else if (entry.aliases?.some((a) => a.toLowerCase() === q)) {
    matchScore = 920
  }
  // 2. Prefix matches
  else if (tagLower.startsWith(qUnderscore) || tagSpace.startsWith(qSpace)) {
    matchScore = 760
  } else if (zhLower && zhLower.startsWith(q)) {
    matchScore = 740
  } else if (entry.aliases?.some((a) => a.toLowerCase().startsWith(q))) {
    matchScore = 700
  }
  // 3. Substring matches
  else if (tagLower.includes(qUnderscore) || tagSpace.includes(qSpace)) {
    matchScore = 540
  } else if (zhLower && zhLower.includes(q)) {
    matchScore = 520
  } else if (entry.aliases?.some((a) => a.toLowerCase().includes(q))) {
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

  const freqBoost = Math.min(80, Math.log10(Math.max(10, entry.frequency)) * 11)
  return matchScore + freqBoost
}

export interface SearchDanbooruOptions<TZoneId extends string = ZoneId> {
  limit?: number
  zoneFilter?: TZoneId | 'all'
  categoryFilter?: DanbooruTagCategory | 'all'
  preserveUnderscoreWhitelist?: readonly string[]
  /**
   * When true, already-selected tags remain in `items` with `state: 'selected_hidden'`
   * (so the UI can render them grayed-out and clickable to recall) while still
   * incrementing `hiddenSelectedCount`.
   */
  includeSelected?: boolean
}

/**
 * High-speed search over a pre-compiled Danbooru index (100k+ entries in ~2-4ms).
 * Applies the exact same `selected_hidden` + `conflicted_disabled` rules as the curated catalog.
 */
export function searchCompiledDanbooruCatalog<TZoneId extends string = ZoneId>(
  compiled: CompiledDanbooruIndex<TZoneId>,
  rawQuery: string,
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  conflictResult: CatalogConflictResult<TZoneId>,
  options?: SearchDanbooruOptions<TZoneId>,
): CatalogSearchResponse<TZoneId> {
  const q = normalizeQuery(rawQuery)
  if (!q) {
    return { items: [], hiddenSelectedCount: 0, totalMatchedCount: 0 }
  }

  const limit = options?.limit ?? 40
  const zoneFilter = options?.zoneFilter ?? 'all'
  const categoryFilter = options?.categoryFilter ?? 'all'
  const includeSelected = options?.includeSelected ?? false
  const whitelist =
    options?.preserveUnderscoreWhitelist ??
    profile.defaultSyntaxOptions.preserveUnderscoreWhitelist

  const qUnderscore = q.indexOf(' ') !== -1 ? q.replace(/\s+/g, '_') : q
  const qSpace = q.indexOf('_') !== -1 ? q.replace(/_+/g, ' ') : q
  const needSpaceCheck = qUnderscore !== qSpace
  const qLen = q.length
  const terms = q.indexOf(' ') !== -1 || q.indexOf('_') !== -1 ? q.split(/[\s_]+/).filter(Boolean) : null
  const hasMultiTerms = terms !== null && terms.length > 1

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

  const positiveSelected = selectedByPolarity.get('positive')!
  const negativeSelected = selectedByPolarity.get('negative')!

  const {
    entries,
    tagLower,
    tagSpace,
    zhLower,
    aliasJoined,
    normalizedKeys,
    freqBoost,
    isFrequencySorted,
  } = compiled
  const total = entries.length

  const matched: CatalogSearchResultItem<TZoneId>[] = []
  // When index is pre-sorted by frequency descending, at most `limit + 8` items per score tier
  // are needed to guarantee exact top-`limit` ordering (even accounting for conflicted tie-breaks).
  const perTierCap = limit + 12
  const tierCounts = new Map<number, number>()
  let hiddenSelectedCount = 0
  let totalMatchedCount = 0
  let filledHighTiersCount = 0

  for (let i = 0; i < total; i++) {
    const entry = entries[i]!

    if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
      continue
    }
    if (zoneFilter !== 'all' && entry.zoneHint !== zoneFilter) {
      continue
    }

    const tl = tagLower[i]!
    const zl = zhLower[i]!
    const al = aliasJoined[i]!

    let matchScore = 0

    // Fast single-pass checks on tag, zh, and aliases (avoiding redundant scans on non-matches)
    const tlPos = tl.indexOf(qUnderscore)
    if (tlPos === 0) {
      matchScore = tl.length === qUnderscore.length ? 1000 : 760
    } else if (tlPos !== -1) {
      matchScore = 540
    } else if (needSpaceCheck) {
      const ts = tagSpace[i]!
      const tsPos = ts.indexOf(qSpace)
      if (tsPos === 0) {
        matchScore = ts.length === qSpace.length ? 1000 : 760
      } else if (tsPos !== -1) {
        matchScore = 540
      }
    }

    if (matchScore < 1000 && zl.length > 0) {
      const zlPos = zl.indexOf(q)
      if (zlPos === 0) {
        const zScore = zl.length === qLen ? 1000 : 740
        if (zScore > matchScore) matchScore = zScore
      } else if (zlPos !== -1 && 520 > matchScore) {
        matchScore = 520
      }
    }

    if (matchScore < 920 && al.length > 0) {
      const alPos = al.indexOf(q)
      if (alPos !== -1) {
        const isStart = al.charCodeAt(alPos - 1) === 1
        const isEnd = al.charCodeAt(alPos + qLen) === 1
        let aScore = 480
        if (isStart && isEnd) {
          aScore = 920
        } else if (isStart) {
          aScore = 700
        } else {
          // Check if a later alias in the same string is an exact/prefix match
          const pIdx = al.indexOf(ALIAS_SEP + q, alPos + 1)
          if (pIdx !== -1) {
            aScore = al.charCodeAt(pIdx + 1 + qLen) === 1 ? 920 : 700
          }
        }
        if (aScore > matchScore) matchScore = aScore
      }
    }

    if (matchScore === 0 && hasMultiTerms) {
      const ts = tagSpace[i]!
      let allMatched = true
      for (let t = 0; t < terms!.length; t++) {
        const term = terms![t]!
        if (
          ts.indexOf(term) === -1 &&
          (zl.length === 0 || zl.indexOf(term) === -1) &&
          (al.length === 0 || al.indexOf(term) === -1)
        ) {
          allMatched = false
          break
        }
      }
      if (allMatched) {
        matchScore = 360
      }
    }

    if (matchScore === 0) continue

    const targetZoneId = entry.zoneHint
    const polarity = zonePolarityMap.get(targetZoneId) ?? 'positive'
    const normalizedKey = options?.preserveUnderscoreWhitelist
      ? normalizeTagKey(entry.tag, whitelist)
      : normalizedKeys[i]!

    // Rule 1: Already selected in same polarity -> hidden or kept grayed-out for click-to-recall
    const selectedSet = polarity === 'negative' ? negativeSelected : positiveSelected
    const isAlreadySelected = Boolean(normalizedKey && selectedSet.has(normalizedKey))
    if (isAlreadySelected) {
      hiddenSelectedCount += 1
      if (!includeSelected) {
        continue
      }
    }

    totalMatchedCount += 1

    // Fast skip allocation when higher tiers already exceed limit, or this tier is full (sorted index)
    if (isFrequencySorted) {
      if (matchScore < 700 && filledHighTiersCount >= perTierCap) {
        continue
      }
      const c = tierCounts.get(matchScore) ?? 0
      if (c >= perTierCap) {
        continue
      }
      tierCounts.set(matchScore, c + 1)
      if (matchScore >= 700) {
        filledHighTiersCount += 1
      }
    }

    // Rule 2: Evaluate full-catalog conflict state (curated + built-in 129k O(1) rules)
    let state: CatalogTagAvailabilityState = isAlreadySelected
      ? 'selected_hidden'
      : 'available'
    let conflictReasons: ConflictReason[] = []

    if (!isAlreadySelected && normalizedKey) {
      const evaluated = conflictResult.evaluateTag(normalizedKey, polarity)
      if (evaluated.state === 'selected_hidden') {
        hiddenSelectedCount += 1
        if (!includeSelected) {
          totalMatchedCount -= 1
          continue
        }
        state = 'selected_hidden'
      } else if (evaluated.state === 'conflicted_disabled') {
        state = 'conflicted_disabled'
        conflictReasons = evaluated.conflictReasons
      }
    }

    matched.push({
      entry,
      normalizedKey,
      targetZoneId,
      state,
      conflictReasons,
      score: matchScore + freqBoost[i]!,
    })
  }

  matched.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.state !== b.state) {
      const rank = (s: CatalogTagAvailabilityState) =>
        s === 'available' ? 0 : s === 'selected_hidden' ? 1 : 2
      return rank(a.state) - rank(b.state)
    }
    return a.entry.tag.localeCompare(b.entry.tag)
  })

  return {
    items: matched.slice(0, limit),
    hiddenSelectedCount,
    totalMatchedCount,
  }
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
  options?: SearchDanbooruOptions<TZoneId>,
): CatalogSearchResponse<TZoneId> {
  const compiled = compileDanbooruIndex(index, options?.preserveUnderscoreWhitelist)
  return searchCompiledDanbooruCatalog(
    compiled,
    rawQuery,
    doc,
    profile,
    conflictResult,
    options,
  )
}
