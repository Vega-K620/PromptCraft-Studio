import { normalizeTagKey } from '../syntax'
import type {
  CatalogTagAvailabilityState,
  CatalogTagState,
  ConflictReason,
  CuratedTagEntry,
  PromptDocument,
  PromptProfile,
  ZonePolarity,
} from '../types'
import { getIncompatibleRoles, inferTagConflictProfile } from './tagRules'

export interface CatalogConflictOptions {
  /** Extra kaomoji/symbol entries passed through to `normalizeTagKey`. */
  preserveUnderscoreWhitelist?: readonly string[]
  /**
   * Enable built-in full-catalog O(1) conflict rules for non-curated Danbooru,
   * NSFW card, and custom hand-typed tags (default: `true`).
   */
  enableBuiltinRules?: boolean
}

export interface DynamicTagConflictEvaluation {
  normalizedKey: string
  state: CatalogTagAvailabilityState
  conflictReasons: ConflictReason[]
}

export interface CatalogConflictResult<TZoneId extends string = string> {
  states: CatalogTagState<TZoneId>[]
  byId: Map<string, CatalogTagState<TZoneId>>
  byNormalizedKey: Map<string, CatalogTagState<TZoneId>[]>
  /**
   * Evaluates availability (`available` | `selected_hidden` | `conflicted_disabled`)
   * for ANY tag (curated, 129k Danbooru, NSFW card, or custom) in O(1) time.
   */
  evaluateTag: (
    tagOrKey: string,
    polarity: ZonePolarity,
  ) => DynamicTagConflictEvaluation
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

function pushMutexReason(
  mutexMap: Map<string, ConflictReason[]>,
  group: string,
  reason: ConflictReason,
): void {
  let reasons = mutexMap.get(group)
  if (!reasons) {
    reasons = []
    mutexMap.set(group, reasons)
  }
  const alreadyRecorded = reasons.some(
    (r) =>
      r.normalizedKey === reason.normalizedKey &&
      r.reasonType === 'mutex' &&
      r.mutexGroup === group,
  )
  if (!alreadyRecorded) {
    reasons.push(reason)
  }
}

function pushRoleInstance<TZoneId extends string>(
  roleMap: Map<string, SelectedTagInstance<TZoneId>[]>,
  role: string,
  instance: SelectedTagInstance<TZoneId>,
): void {
  let list = roleMap.get(role)
  if (!list) {
    list = []
    roleMap.set(role, list)
  }
  if (!list.some((i) => i.normalizedKey === instance.normalizedKey)) {
    list.push(instance)
  }
}

/**
 * Evaluates visibility (`selected_hidden`) and conflict lock (`conflicted_disabled`)
 * states for every entry in a curated tag catalog AND provides an O(1) `evaluateTag`
 * evaluator covering the entire 129k+ Danbooru dictionary, NSFW card, and hand-typed tags.
 *
 * Rules:
 * 1. Matching uses `normalizeTagKey(raw)` (case-insensitive, space/underscore normalized,
 *    kaomoji-safe) scoped to the same polarity (`positive` vs `negative`).
 * 2. Any selected tag in the same polarity (whether muted or active) marks matching
 *    candidates as `'selected_hidden'`.
 * 3. Only active (`!token.muted && !track.muted`) selected tags hold conflict locks:
 *    - Curated `mutexGroup` & symmetric `conflicts`
 *    - Built-in full-catalog O(1) `mutexGroups`, symmetric `CONFLICTING_ROLE_PAIRS`,
 *      and explicit `conflicts` from `tagRules.ts`
 * 4. Conflict reasons are deduplicated per conflicting source tag (`normalizedKey`),
 *    preferring catalog-declared reasons before built-in rule reasons.
 * 5. Muting a token or its entire zone immediately releases its conflict locks while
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
  const enableBuiltinRules = options?.enableBuiltinRules ?? true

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

  // Symmetric explicit conflict graph per polarity (from curated catalog): keyA -> Set<keyB>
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

  // Pre-compute active mutex group locks (curated + builtin), active semantic roles,
  // and reverse active explicit conflict targets per polarity.
  const curatedMutexSourcesByPolarity = new Map<
    ZonePolarity,
    Map<string, ConflictReason[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  const builtinMutexSourcesByPolarity = new Map<
    ZonePolarity,
    Map<string, ConflictReason[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  const activeRolesByPolarity = new Map<
    ZonePolarity,
    Map<string, SelectedTagInstance<TZoneId>[]>
  >([
    ['positive', new Map()],
    ['negative', new Map()],
  ])

  const activeRuleExplicitTargetsByPolarity = new Map<
    ZonePolarity,
    Map<string, SelectedTagInstance<TZoneId>[]>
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
    const curatedMutexMap = curatedMutexSourcesByPolarity.get(polarity)!
    const builtinMutexMap = builtinMutexSourcesByPolarity.get(polarity)!
    const roleMap = activeRolesByPolarity.get(polarity)!
    const ruleExplicitTargetMap = activeRuleExplicitTargetsByPolarity.get(polarity)!
    const instanceKeyMap = activeInstancesByKeyAndPolarity.get(polarity)!

    for (const instance of activeInstances) {
      const existingInstances = instanceKeyMap.get(instance.normalizedKey)
      if (existingInstances) {
        existingInstances.push(instance)
      } else {
        instanceKeyMap.set(instance.normalizedKey, [instance])
      }

      const matchedEntries = catalogKeyMap.get(instance.normalizedKey)
      const firstCatalogMeta = matchedEntries?.[0]

      // Curated mutex group locks
      if (matchedEntries) {
        for (const matchedEntry of matchedEntries) {
          if (!matchedEntry.mutexGroup) continue
          pushMutexReason(curatedMutexMap, matchedEntry.mutexGroup, {
            tag: matchedEntry.tag,
            normalizedKey: instance.normalizedKey,
            zh: instance.zh ?? matchedEntry.zh,
            reasonType: 'mutex',
            mutexGroup: matchedEntry.mutexGroup,
            sourceZoneId: instance.zoneId,
            sourceTokenId: instance.tokenId,
          })
        }
      }

      // Built-in O(1) full-catalog rule locks (works for ALL 129k tags, NSFW & hand-typed tags)
      if (enableBuiltinRules) {
        const inferred = inferTagConflictProfile(instance.normalizedKey)
        const displayTag = firstCatalogMeta?.tag ?? instance.raw
        const displayZh = instance.zh ?? firstCatalogMeta?.zh

        for (const group of inferred.mutexGroups) {
          pushMutexReason(builtinMutexMap, group, {
            tag: displayTag,
            normalizedKey: instance.normalizedKey,
            zh: displayZh,
            reasonType: 'mutex',
            mutexGroup: group,
            sourceZoneId: instance.zoneId,
            sourceTokenId: instance.tokenId,
          })
        }

        for (const role of inferred.roles) {
          pushRoleInstance(roleMap, role, instance)
        }

        for (const targetConflictKey of inferred.conflicts) {
          if (targetConflictKey === instance.normalizedKey) continue
          let list = ruleExplicitTargetMap.get(targetConflictKey)
          if (!list) {
            list = []
            ruleExplicitTargetMap.set(targetConflictKey, list)
          }
          if (!list.some((i) => i.normalizedKey === instance.normalizedKey)) {
            list.push(instance)
          }
        }
      }
    }
  }

  /**
   * Core O(1) evaluator shared by both curated catalog entries and dynamic 129k/NSFW tags.
   */
  function evaluateCandidate(
    key: string,
    polarity: ZonePolarity,
    curatedMutexGroup?: string,
  ): DynamicTagConflictEvaluation {
    if (!key) {
      return { normalizedKey: '', state: 'available', conflictReasons: [] }
    }

    const selectedSet = selectedKeysByPolarity.get(polarity)!
    // Priority 1: Already selected in same polarity -> hidden
    if (selectedSet.has(key)) {
      return {
        normalizedKey: key,
        state: 'selected_hidden',
        conflictReasons: [],
      }
    }

    const conflictReasons: ConflictReason[] = []
    const seenSourceKeys = new Set<string>()

    const catalogKeyMap = catalogByPolarityAndKey.get(polarity)!
    const instanceKeyMap = activeInstancesByKeyAndPolarity.get(polarity)!
    const curatedMutexMap = curatedMutexSourcesByPolarity.get(polarity)!
    const builtinMutexMap = builtinMutexSourcesByPolarity.get(polarity)!
    const roleMap = activeRolesByPolarity.get(polarity)!
    const ruleExplicitTargetMap = activeRuleExplicitTargetsByPolarity.get(polarity)!

    const pushReason = (reason: ConflictReason) => {
      if (reason.normalizedKey === key) return
      if (seenSourceKeys.has(reason.normalizedKey)) return
      seenSourceKeys.add(reason.normalizedKey)
      conflictReasons.push(reason)
    }

    const pushExplicitInstance = (inst: SelectedTagInstance<TZoneId>) => {
      if (inst.normalizedKey === key || seenSourceKeys.has(inst.normalizedKey)) return
      const catalogMeta = catalogKeyMap.get(inst.normalizedKey)?.[0]
      pushReason({
        tag: catalogMeta?.tag ?? inst.raw,
        normalizedKey: inst.normalizedKey,
        zh: inst.zh ?? catalogMeta?.zh,
        reasonType: 'explicit',
        sourceZoneId: inst.zoneId,
        sourceTokenId: inst.tokenId,
      })
    }

    // Priority 2a: Curated mutexGroup conflicts (checks both curated AND builtin active sources in that group)
    const candidateCuratedGroups = new Set<string>()
    if (curatedMutexGroup) {
      candidateCuratedGroups.add(curatedMutexGroup)
    } else {
      const matchedCatalogEntries = catalogKeyMap.get(key)
      if (matchedCatalogEntries) {
        for (const e of matchedCatalogEntries) {
          if (e.mutexGroup) candidateCuratedGroups.add(e.mutexGroup)
        }
      }
    }

    for (const group of candidateCuratedGroups) {
      const curatedReasons = curatedMutexMap.get(group)
      if (curatedReasons) {
        for (const reason of curatedReasons) pushReason(reason)
      }
      if (enableBuiltinRules) {
        const builtinReasons = builtinMutexMap.get(group)
        if (builtinReasons) {
          for (const reason of builtinReasons) pushReason(reason)
        }
      }
    }

    // Priority 2b: Curated explicit symmetric conflicts
    const conflictGraph = symmetricConflictsByPolarity.get(polarity)!
    const conflictingKeys = conflictGraph.get(key)
    if (conflictingKeys && conflictingKeys.size > 0) {
      for (const otherKey of conflictingKeys) {
        const activeMatches = instanceKeyMap.get(otherKey)
        if (!activeMatches || activeMatches.length === 0) continue
        pushExplicitInstance(activeMatches[0]!)
      }
    }

    // Priority 2c: Built-in full-catalog O(1) rules (mutex groups, incompatible roles, explicit conflicts)
    if (enableBuiltinRules) {
      const inferred = inferTagConflictProfile(key)

      // Built-in mutex groups (matches active tags from curated OR builtin rules)
      for (const group of inferred.mutexGroups) {
        const curatedReasons = curatedMutexMap.get(group)
        if (curatedReasons) {
          for (const reason of curatedReasons) pushReason(reason)
        }
        const builtinReasons = builtinMutexMap.get(group)
        if (builtinReasons) {
          for (const reason of builtinReasons) pushReason(reason)
        }
      }

      // Built-in symmetric role incompatibility pairs
      for (const role of inferred.roles) {
        const incompatibleRoles = getIncompatibleRoles(role)
        if (!incompatibleRoles) continue
        for (const otherRole of incompatibleRoles) {
          const activeRoleSources = roleMap.get(otherRole)
          if (!activeRoleSources) continue
          for (const inst of activeRoleSources) {
            pushExplicitInstance(inst)
          }
        }
      }

      // Built-in direct explicit conflicts (candidate -> active)
      for (const otherKey of inferred.conflicts) {
        const activeMatches = instanceKeyMap.get(otherKey)
        if (!activeMatches || activeMatches.length === 0) continue
        pushExplicitInstance(activeMatches[0]!)
      }

      // Built-in direct explicit conflicts (active -> candidate)
      const reverseActiveSources = ruleExplicitTargetMap.get(key)
      if (reverseActiveSources) {
        for (const inst of reverseActiveSources) {
          pushExplicitInstance(inst)
        }
      }
    }

    return {
      normalizedKey: key,
      state: conflictReasons.length > 0 ? 'conflicted_disabled' : 'available',
      conflictReasons,
    }
  }

  // Compute state for every curated catalog entry
  const states: CatalogTagState<TZoneId>[] = []
  const byId = new Map<string, CatalogTagState<TZoneId>>()
  const byNormalizedKey = new Map<string, CatalogTagState<TZoneId>[]>()

  for (const entry of catalog) {
    const polarity = zonePolarityMap.get(entry.zoneId) ?? 'positive'
    const key = normalizeTagKey(entry.tag, whitelist)
    const evalRes = evaluateCandidate(key, polarity, entry.mutexGroup)

    const state: CatalogTagState<TZoneId> = {
      entry,
      normalizedKey: key,
      state: evalRes.state,
      conflictReasons: evalRes.conflictReasons,
    }

    states.push(state)
    byId.set(entry.id, state)
    if (key) {
      const list = byNormalizedKey.get(key)
      if (list) list.push(state)
      else byNormalizedKey.set(key, [state])
    }
  }

  const evaluateTag = (
    tagOrKey: string,
    polarity: ZonePolarity,
  ): DynamicTagConflictEvaluation => {
    const key = normalizeTagKey(tagOrKey, whitelist)
    return evaluateCandidate(key, polarity)
  }

  return {
    states,
    byId,
    byNormalizedKey,
    evaluateTag,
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
