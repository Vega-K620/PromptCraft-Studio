import { normalizeTagKey } from '../syntax'
import type {
  CatalogTagState,
  ConflictReason,
  CuratedTagEntry,
  PromptDocument,
  PromptProfile,
  ZonePolarity,
} from '../types'

export interface CatalogConflictOptions {
  /** Extra kaomoji/symbol entries passed through to `normalizeTagKey`. */
  preserveUnderscoreWhitelist?: readonly string[]
}

export interface CatalogConflictResult<TZoneId extends string = string> {
  states: CatalogTagState<TZoneId>[]
  byId: Map<string, CatalogTagState<TZoneId>>
  byNormalizedKey: Map<string, CatalogTagState<TZoneId>[]>
}

interface SelectedTagInstance<TZoneId extends string> {
  raw: string
  normalizedKey: string
  zh?: string
  zoneId: TZoneId
  tokenId: string
  polarity: ZonePolarity
  isActive: boolean
}

function addToSetMap(map: Map<string, Set<string>>, key: string, value: string): void {
  let set = map.get(key)
  if (!set) {
    set = new Set<string>()
    map.set(key, set)
  }
  set.add(value)
}

/**
 * Evaluates visibility (`selected_hidden`) and conflict lock (`conflicted_disabled`)
 * states for every entry in a curated tag catalog against the current `PromptDocument`.
 *
 * Rules:
 * 1. Matching uses `normalizeTagKey(raw)` (case-insensitive, space/underscore normalized,
 *    kaomoji-safe) scoped to the same polarity (`positive` vs `negative`).
 * 2. Any selected tag in the same polarity (whether muted or active) marks matching
 *    catalog entries as `'selected_hidden'`.
 * 3. Only active (`!token.muted && !track.muted`) selected tags hold conflict locks:
 *    - `mutexGroup`: locks all other catalog entries sharing the same `mutexGroup`
 *      within the same polarity.
 *    - `conflicts`: computed symmetrically (`A conflicts B` <=> `B conflicts A`),
 *      even if the active tag was manually typed rather than picked from the catalog.
 * 4. Muting a token or its entire zone immediately releases its conflict locks while
 *    keeping the token itself hidden from the candidate pool to prevent duplicate adds.
 */
export function evaluateCatalogConflicts<TZoneId extends string>(
  catalog: readonly CuratedTagEntry<TZoneId>[],
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  options?: CatalogConflictOptions,
): CatalogConflictResult<TZoneId> {
  const whitelist =
    options?.preserveUnderscoreWhitelist ??
    profile.defaultSyntaxOptions.preserveUnderscoreWhitelist

  // Map zoneId -> polarity
  const zonePolarityMap = new Map<TZoneId, ZonePolarity>()
  for (const zone of profile.zones) {
    zonePolarityMap.set(zone.id, zone.polarity)
  }

  // Index catalog metadata by polarity + normalizedKey for mutex lookup & symmetric conflicts
  const catalogByPolarityAndKey = new Map<
    ZonePolarity,
    Map<string, CuratedTagEntry<TZoneId>[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  // Symmetric explicit conflict graph per polarity: keyA -> Set<keyB>
  const symmetricConflictsByPolarity = new Map<
    ZonePolarity,
    Map<string, Set<string>>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  for (const entry of catalog) {
    const polarity = zonePolarityMap.get(entry.zoneId) ?? 'positive'
    const key = normalizeTagKey(entry.tag, whitelist)
    if (!key) continue

    const keyMap = catalogByPolarityAndKey.get(polarity)!
    const list = keyMap.get(key)
    if (list) {
      list.push(entry)
    } else {
      keyMap.set(key, [entry])
    }

    if (entry.conflicts && entry.conflicts.length > 0) {
      const conflictGraph = symmetricConflictsByPolarity.get(polarity)!
      for (const rawConflict of entry.conflicts) {
        const conflictKey = normalizeTagKey(rawConflict, whitelist)
        if (!conflictKey || conflictKey === key) continue
        addToSetMap(conflictGraph, key, conflictKey)
        addToSetMap(conflictGraph, conflictKey, key)
      }
    }
  }

  // Collect all selected tag instances per polarity
  const selectedKeysByPolarity = new Map<ZonePolarity, Set<string>>([
    ['positive', new Set()],
    ['negative', new Set()],
  ])
  const activeInstancesByPolarity = new Map<
    ZonePolarity,
    SelectedTagInstance<TZoneId>[]
  >([
    ['positive', []],
    ['negative', []],
  ])

  for (const zone of profile.zones) {
    const track = doc.tracks[zone.id]
    if (!track) continue
    const polarity = zone.polarity
    const selectedSet = selectedKeysByPolarity.get(polarity)!
    const activeList = activeInstancesByPolarity.get(polarity)!

    for (const item of track.items) {
      if (item.kind !== 'tag') continue
      const key = normalizeTagKey(item.raw, whitelist)
      if (!key) continue

      // Any selected tag (active OR muted) hides the candidate from the pool
      selectedSet.add(key)

      const isActive = !track.muted && !item.muted
      if (isActive) {
        activeList.push({
          raw: item.raw,
          normalizedKey: key,
          zh: item.zh,
          zoneId: zone.id,
          tokenId: item.id,
          polarity,
          isActive: true,
        })
      }
    }
  }

  // Pre-compute active mutex group locks & active explicit conflict triggers per polarity
  const activeMutexSourcesByPolarity = new Map<
    ZonePolarity,
    Map<string, ConflictReason[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  const activeInstancesByKeyAndPolarity = new Map<
    ZonePolarity,
    Map<string, SelectedTagInstance<TZoneId>[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  for (const polarity of ['positive', 'negative'] as const) {
    const activeInstances = activeInstancesByPolarity.get(polarity)!
    const catalogKeyMap = catalogByPolarityAndKey.get(polarity)!
    const mutexMap = activeMutexSourcesByPolarity.get(polarity)!
    const instanceKeyMap = activeInstancesByKeyAndPolarity.get(polarity)!

    for (const instance of activeInstances) {
      const existingInstances = instanceKeyMap.get(instance.normalizedKey)
      if (existingInstances) {
        existingInstances.push(instance)
      } else {
        instanceKeyMap.set(instance.normalizedKey, [instance])
      }

      const matchedEntries = catalogKeyMap.get(instance.normalizedKey)
      if (!matchedEntries) continue

      for (const matchedEntry of matchedEntries) {
        if (!matchedEntry.mutexGroup) continue
        const group = matchedEntry.mutexGroup
        let reasons = mutexMap.get(group)
        if (!reasons) {
          reasons = []
          mutexMap.set(group, reasons)
        }
        const alreadyRecorded = reasons.some(
          (r) =>
            r.normalizedKey === instance.normalizedKey &&
            r.reasonType === 'mutex' &&
            r.mutexGroup === group,
        )
        if (!alreadyRecorded) {
          reasons.push({
            tag: matchedEntry.tag,
            normalizedKey: instance.normalizedKey,
            zh: instance.zh ?? matchedEntry.zh,
            reasonType: 'mutex',
            mutexGroup: group,
            sourceZoneId: instance.zoneId,
            sourceTokenId: instance.tokenId,
          })
        }
      }
    }
  }

  // Compute state for every catalog entry
  const states: CatalogTagState<TZoneId>[] = []
  const byId = new Map<string, CatalogTagState<TZoneId>>()
  const byNormalizedKey = new Map<string, CatalogTagState<TZoneId>[]>()

  for (const entry of catalog) {
    const polarity = zonePolarityMap.get(entry.zoneId) ?? 'positive'
    const key = normalizeTagKey(entry.tag, whitelist)
    const selectedSet = selectedKeysByPolarity.get(polarity)!

    // Priority 1: Already selected in same polarity -> hidden
    if (key && selectedSet.has(key)) {
      const result: CatalogTagState<TZoneId> = {
        entry,
        normalizedKey: key,
        state: 'selected_hidden',
        conflictReasons: [],
      }
      states.push(result)
      byId.set(entry.id, result)
      const list = byNormalizedKey.get(key)
      if (list) list.push(result)
      else byNormalizedKey.set(key, [result])
      continue
    }

    // Priority 2: Conflict lock from active (unmuted) selected tags
    const conflictReasons: ConflictReason[] = []
    const seenReasonKeys = new Set<string>()

    // 2a. mutexGroup conflicts
    if (entry.mutexGroup) {
      const mutexReasons = activeMutexSourcesByPolarity
        .get(polarity)!
        .get(entry.mutexGroup)
      if (mutexReasons) {
        for (const reason of mutexReasons) {
          if (reason.normalizedKey === key) continue
          const dedupKey = `mutex:${reason.mutexGroup}:${reason.normalizedKey}`
          if (!seenReasonKeys.has(dedupKey)) {
            seenReasonKeys.add(dedupKey)
            conflictReasons.push(reason)
          }
        }
      }
    }

    // 2b. Explicit symmetric conflicts
    const conflictGraph = symmetricConflictsByPolarity.get(polarity)!
    const conflictingKeys = key ? conflictGraph.get(key) : undefined
    if (conflictingKeys && conflictingKeys.size > 0) {
      const instanceKeyMap = activeInstancesByKeyAndPolarity.get(polarity)!
      const catalogKeyMap = catalogByPolarityAndKey.get(polarity)!

      for (const otherKey of conflictingKeys) {
        const activeMatches = instanceKeyMap.get(otherKey)
        if (!activeMatches || activeMatches.length === 0) continue

        const firstActive = activeMatches[0]!
        const catalogMeta = catalogKeyMap.get(otherKey)?.[0]
        const dedupKey = `explicit:${otherKey}`
        if (!seenReasonKeys.has(dedupKey)) {
          seenReasonKeys.add(dedupKey)
          conflictReasons.push({
            tag: catalogMeta?.tag ?? firstActive.raw,
            normalizedKey: otherKey,
            zh: firstActive.zh ?? catalogMeta?.zh,
            reasonType: 'explicit',
            sourceZoneId: firstActive.zoneId,
            sourceTokenId: firstActive.tokenId,
          })
        }
      }
    }

    const state: CatalogTagState<TZoneId> = {
      entry,
      normalizedKey: key,
      state:
        conflictReasons.length > 0 ? 'conflicted_disabled' : 'available',
      conflictReasons,
    }

    states.push(state)
    byId.set(entry.id, state)
    if (key) {
      const list = byNormalizedKey.get(key)
      if (list) list.push(state)
      else byNormalizedKey.set(key, [state])
    }
  }

  return {
    states,
    byId,
    byNormalizedKey,
  }
}

/**
 * Convenience helper to evaluate catalog states scoped to a single zone.
 */
export function evaluateZoneCatalogConflicts<TZoneId extends string>(
  catalog: readonly CuratedTagEntry<TZoneId>[],
  doc: PromptDocument<TZoneId>,
  profile: PromptProfile<TZoneId>,
  zoneId: TZoneId,
  options?: CatalogConflictOptions,
): CatalogTagState<TZoneId>[] {
  const full = evaluateCatalogConflicts(catalog, doc, profile, options)
  return full.states.filter((item) => item.entry.zoneId === zoneId)
}
