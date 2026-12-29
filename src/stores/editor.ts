import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  buildDocumentFromClassifiedItems,
  createEmptyPromptDocument,
  evaluateCatalogConflicts,
  getZonePolarity,
  lintPromptDocument,
  normalizeTagKey,
  resolveEffectiveSyntaxOptions,
  serializeDocument,
  unescapeParentheses,
  type BreakTokenItem,
  type BuiltinPromptProfile,
  type CatalogConflictResult,
  type CatalogTagState,
  type ClassifiedTokenItem,
  type CuratedTagEntry,
  type DanbooruTagCategory,
  type DynamicTokenItem,
  type LintReport,
  type LoraTokenItem,
  type PromptClientProfile,
  type PromptDocument,
  type PromptTokenItem,
  type SerializedPromptOutput,
  type SyntaxOptions,
  type TagTokenItem,
  type ZoneDefinition,
  type ZoneId,
  type ZonePolarity,
} from '@/core'
import { createId } from '@/utils/id'
import {
  searchCompiledDanbooruCatalog,
  type CatalogSearchResponse,
} from '@/utils/catalogSearch'
import { clonePlain } from '@/utils/storage'
import { useAppStore } from './app'
import { useCatalogStore } from './catalog'

export interface CuratedSubGroupView {
  subGroupId: string
  subGroupLabel: string
  visibleItems: CatalogTagState<ZoneId>[]
  hiddenCount: number
  conflictedCount: number
  totalCount: number
}

function clampWeight(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 1.0
  const clamped = Math.min(max, Math.max(min, value))
  return Math.round(clamped * 100) / 100
}

function stripArtistPrefixForKey(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('@')) return trimmed.slice(1).trim()
  if (/^artist:\s*/i.test(trimmed)) return trimmed.replace(/^artist:\s*/i, '').trim()
  return trimmed
}

export const useEditorStore = defineStore('editor', () => {
  const appStore = useAppStore()
  const catalogStore = useCatalogStore()

  const profile = computed<BuiltinPromptProfile<ZoneId>>(() => appStore.activeProfile)
  const client = computed<PromptClientProfile>(() => appStore.activeClient)
  const doc = ref<PromptDocument<ZoneId>>(createEmptyPromptDocument(profile.value))
  const syntaxOptions = ref<SyntaxOptions>(
    resolveEffectiveSyntaxOptions(profile.value, client.value),
  )

  const activeCatalogZoneId = ref<ZoneId>('quality')
  const searchQuery = ref('')
  const searchCategoryFilter = ref<DanbooruTagCategory | 'all'>('all')
  const highlightedLocation = ref<{ zoneId: ZoneId; tokenId: string } | null>(null)
  let highlightTimer: ReturnType<typeof setTimeout> | null = null

  // ---------------------------------------------------------------------------
  // Derived views
  // ---------------------------------------------------------------------------
  const zoneDefMap = computed<Map<ZoneId, ZoneDefinition<ZoneId>>>(() => {
    const map = new Map<ZoneId, ZoneDefinition<ZoneId>>()
    for (const z of profile.value.zones) {
      map.set(z.id, z)
    }
    return map
  })

  const orderedZoneDefs = computed<ZoneDefinition<ZoneId>[]>(() => {
    const result: ZoneDefinition<ZoneId>[] = []
    for (const zoneId of doc.value.zoneOrder) {
      const def = zoneDefMap.value.get(zoneId)
      if (def) result.push(def)
    }
    return result
  })

  const positiveZoneDefs = computed(() =>
    orderedZoneDefs.value.filter((z) => z.polarity === 'positive'),
  )

  const negativeZoneDefs = computed(() =>
    orderedZoneDefs.value.filter((z) => z.polarity === 'negative'),
  )

  const selectedTagKeysByPolarity = computed<Record<ZonePolarity, Set<string>>>(() => {
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist
    const positive = new Set<string>()
    const negative = new Set<string>()
    for (const zone of profile.value.zones) {
      const track = doc.value.tracks[zone.id]
      if (!track) continue
      const target = zone.polarity === 'negative' ? negative : positive
      for (const item of track.items) {
        if (item.kind !== 'tag') continue
        const key = normalizeTagKey(item.raw, whitelist)
        if (key) target.add(key)
        if (zone.id === 'artist_style') {
          const stripped = normalizeTagKey(stripArtistPrefixForKey(item.raw), whitelist)
          if (stripped) target.add(stripped)
        }
      }
    }
    return { positive, negative }
  })

  const catalogConflictResult = computed<CatalogConflictResult<ZoneId>>(() =>
    evaluateCatalogConflicts(catalogStore.curatedEntries, doc.value, profile.value, {
      preserveUnderscoreWhitelist: syntaxOptions.value.preserveUnderscoreWhitelist,
    }),
  )

  const serializedOutput = computed<SerializedPromptOutput<ZoneId>>(() =>
    serializeDocument(doc.value, profile.value, syntaxOptions.value),
  )

  const lintReport = computed<LintReport>(() =>
    lintPromptDocument(doc.value, profile.value, {
      syntaxOptions: syntaxOptions.value,
    }),
  )

  const activeZoneSubGroups = computed<CuratedSubGroupView[]>(() => {
    const targetZone = activeCatalogZoneId.value
    const groupOrder: string[] = []
    const groupMap = new Map<string, CuratedSubGroupView>()

    for (const state of catalogConflictResult.value.states) {
      if (state.entry.zoneId !== targetZone) continue
      const { subGroupId, subGroupLabel } = state.entry
      let group = groupMap.get(subGroupId)
      if (!group) {
        group = {
          subGroupId,
          subGroupLabel,
          visibleItems: [],
          hiddenCount: 0,
          conflictedCount: 0,
          totalCount: 0,
        }
        groupMap.set(subGroupId, group)
        groupOrder.push(subGroupId)
      }

      group.totalCount += 1
      if (state.state === 'selected_hidden') {
        group.hiddenCount += 1
      } else {
        if (state.state === 'conflicted_disabled') {
          group.conflictedCount += 1
        }
        group.visibleItems.push(state)
      }
    }

    return groupOrder.map((id) => groupMap.get(id)!)
  })

  const activeZoneCatalogSummary = computed(() => {
    let available = 0
    let hidden = 0
    let conflicted = 0
    for (const g of activeZoneSubGroups.value) {
      hidden += g.hiddenCount
      conflicted += g.conflictedCount
      available += g.visibleItems.length - g.conflictedCount
    }
    return { available, hidden, conflicted }
  })

  const searchResults = computed<CatalogSearchResponse<ZoneId>>(() =>
    searchCompiledDanbooruCatalog(
      catalogStore.compiledIndex,
      searchQuery.value,
      doc.value,
      profile.value,
      catalogConflictResult.value,
      {
        limit: 40,
        categoryFilter: searchCategoryFilter.value,
        includeSelected: true,
        preserveUnderscoreWhitelist:
          syntaxOptions.value.preserveUnderscoreWhitelist ===
          DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.preserveUnderscoreWhitelist
            ? undefined
            : syntaxOptions.value.preserveUnderscoreWhitelist,
      },
    ),
  )

  const documentStats = computed(() => {
    let totalTokens = 0
    let activeTokens = 0
    let mutedTokens = 0
    let positiveTokens = 0
    let negativeTokens = 0

    for (const zone of profile.value.zones) {
      const track = doc.value.tracks[zone.id]
      if (!track) continue
      for (const item of track.items) {
        totalTokens += 1
        const isMuted = track.muted || item.muted
        if (isMuted) {
          mutedTokens += 1
        } else {
          activeTokens += 1
        }
        if (zone.polarity === 'negative') {
          negativeTokens += 1
        } else {
          positiveTokens += 1
        }
      }
    }

    return {
      totalTokens,
      activeTokens,
      mutedTokens,
      positiveTokens,
      negativeTokens,
    }
  })

  // ---------------------------------------------------------------------------
  // Token actions
  // ---------------------------------------------------------------------------
  function addTagToken(
    zoneId: ZoneId,
    payload: {
      raw: string
      zh?: string
      weight?: number
      catalogId?: string
    },
  ): TagTokenItem | null {
    const cleanedRaw = unescapeParentheses(payload.raw).trim().replace(/\s+/g, ' ')
    if (!cleanedRaw) return null

    const track = doc.value.tracks[zoneId]
    if (!track) return null

    const normalizedKey = normalizeTagKey(
      cleanedRaw,
      syntaxOptions.value.preserveUnderscoreWhitelist,
    )
    // Avoid adding exact duplicate into the same zone
    const duplicateInZone = track.items.some(
      (item) =>
        item.kind === 'tag' &&
        normalizeTagKey(item.raw, syntaxOptions.value.preserveUnderscoreWhitelist) ===
          normalizedKey,
    )
    if (duplicateInZone) return null

    const token: TagTokenItem = {
      id: createId('tag'),
      kind: 'tag',
      raw: cleanedRaw,
      zh: payload.zh ?? catalogStore.lookupZh(cleanedRaw),
      weight: clampWeight(
        payload.weight ?? 1.0,
        profile.value.paramSpec.minWeight,
        profile.value.paramSpec.maxWeight,
      ),
      muted: false,
      catalogId: payload.catalogId,
    }

    track.items.push(token)
    if (track.collapsed) {
      track.collapsed = false
    }
    return token
  }

  function addCuratedEntry(entry: CuratedTagEntry<ZoneId>): TagTokenItem | null {
    const state = catalogConflictResult.value.byId.get(entry.id)
    if (state && state.state !== 'available') {
      return null
    }
    return addTagToken(entry.zoneId, {
      raw: entry.tag,
      zh: entry.zh,
      catalogId: entry.id,
    })
  }

  /**
   * Adds a catalog tag (curated or full 129k Danbooru) while strictly enforcing
   * full-catalog conflict locks so conflicted tags can never be selected.
   */
  function addCatalogTag(
    zoneId: ZoneId,
    payload: {
      raw: string
      zh?: string
      curatedEntry?: CuratedTagEntry<ZoneId>
      isArtistTag?: boolean
    },
  ): TagTokenItem | null {
    if (payload.curatedEntry) {
      return addCuratedEntry(payload.curatedEntry)
    }
    const polarity = getZonePolarity(profile.value, zoneId) ?? 'positive'
    const key = normalizeTagKey(
      payload.raw,
      syntaxOptions.value.preserveUnderscoreWhitelist,
    )
    if (!key) return null
    const evalState = catalogConflictResult.value.evaluateTag(key, polarity)
    if (evalState.state !== 'available') {
      return null
    }
    let nextRaw = payload.raw
    if (payload.isArtistTag && zoneId === 'artist_style') {
      const mode = syntaxOptions.value.artistPrefixMode ?? 'none'
      const base = stripArtistPrefixForKey(nextRaw)
      if (mode === 'at') nextRaw = `@${base}`
      else if (mode === 'artist_colon') nextRaw = `artist:${base}`
    }
    return addTagToken(zoneId, {
      raw: nextRaw,
      zh: payload.zh,
    })
  }

  function findTagTokenLocation(
    normalizedKey: string,
    polarity: ZonePolarity,
  ): { zoneId: ZoneId; tokenId: string } | null {
    if (!normalizedKey) return null
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist
    for (const zoneId of doc.value.zoneOrder) {
      if (getZonePolarity(profile.value, zoneId) !== polarity) continue
      const track = doc.value.tracks[zoneId]
      if (!track) continue
      for (const item of track.items) {
        if (item.kind !== 'tag') continue
        const itemKey = normalizeTagKey(item.raw, whitelist)
        const strippedKey =
          zoneId === 'artist_style'
            ? normalizeTagKey(stripArtistPrefixForKey(item.raw), whitelist)
            : ''
        if (itemKey === normalizedKey || strippedKey === normalizedKey) {
          return { zoneId, tokenId: item.id }
        }
      }
    }
    return null
  }

  /**
   * Recalls (removes) all occurrences of a selected catalog tag within the given polarity.
   * Restores the catalog item to unselected state and releases any conflicts it held.
   */
  function recallTagByKey(
    normalizedKey: string,
    polarity: ZonePolarity,
  ): { zoneId: ZoneId; tokenId: string; removedCount: number } | null {
    if (!normalizedKey) return null
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist
    let firstRemoved: { zoneId: ZoneId; tokenId: string } | null = null
    let removedCount = 0

    for (const zoneId of doc.value.zoneOrder) {
      if (getZonePolarity(profile.value, zoneId) !== polarity) continue
      const track = doc.value.tracks[zoneId]
      if (!track) continue
      const nextItems: PromptTokenItem[] = []
      for (const item of track.items) {
        if (item.kind === 'tag') {
          const itemKey = normalizeTagKey(item.raw, whitelist)
          const strippedKey =
            zoneId === 'artist_style'
              ? normalizeTagKey(stripArtistPrefixForKey(item.raw), whitelist)
              : ''
          if (itemKey === normalizedKey || strippedKey === normalizedKey) {
            if (!firstRemoved) {
              firstRemoved = { zoneId, tokenId: item.id }
            }
            removedCount += 1
            continue
          }
        }
        nextItems.push(item)
      }
      if (nextItems.length !== track.items.length) {
        track.items = nextItems
      }
    }

    if (!firstRemoved) return null
    return {
      zoneId: firstRemoved.zoneId,
      tokenId: firstRemoved.tokenId,
      removedCount,
    }
  }

  function addDynamicToken(
    zoneId: ZoneId,
    initialOptions?: Array<{ raw: string; zh?: string }>,
  ): DynamicTokenItem | null {
    const track = doc.value.tracks[zoneId]
    if (!track) return null

    const seed =
      initialOptions && initialOptions.length > 0
        ? initialOptions
        : [
            { raw: 'option_a', zh: '分支 A' },
            { raw: 'option_b', zh: '分支 B' },
          ]

    const token: DynamicTokenItem = {
      id: createId('dyn'),
      kind: 'dynamic',
      options: seed.map((opt) => ({
        id: createId('opt'),
        raw: opt.raw,
        zh: opt.zh ?? catalogStore.lookupZh(opt.raw),
        muted: false,
      })),
      weight: 1.0,
      muted: false,
    }

    track.items.push(token)
    track.collapsed = false
    return token
  }

  function addBreakToken(zoneId: ZoneId): BreakTokenItem | null {
    const track = doc.value.tracks[zoneId]
    if (!track) return null
    const token: BreakTokenItem = {
      id: createId('brk'),
      kind: 'break',
      muted: false,
    }
    track.items.push(token)
    track.collapsed = false
    return token
  }

  function addLoraToken(
    zoneId: ZoneId,
    payload?: { name?: string; weight?: number },
  ): LoraTokenItem | null {
    const track = doc.value.tracks[zoneId]
    if (!track) return null
    const token: LoraTokenItem = {
      id: createId('lora'),
      kind: 'lora',
      name: payload?.name?.trim() || 'my_lora_v1',
      weight: clampWeight(payload?.weight ?? 0.8, -2.0, 2.0),
      muted: false,
    }
    track.items.push(token)
    track.collapsed = false
    return token
  }

  function removeToken(zoneId: ZoneId, tokenId: string): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const idx = track.items.findIndex((t) => t.id === tokenId)
    if (idx === -1) return false
    track.items.splice(idx, 1)
    return true
  }

  function toggleTokenMute(zoneId: ZoneId, tokenId: string): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token) return false
    token.muted = !token.muted
    return true
  }

  function updateTagRaw(zoneId: ZoneId, tokenId: string, newRaw: string): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'tag') return false
    const cleaned = unescapeParentheses(newRaw).trim().replace(/\s+/g, ' ')
    if (!cleaned) return false
    token.raw = cleaned
    token.zh = catalogStore.lookupZh(cleaned) ?? token.zh
    return true
  }

  function stepTokenWeight(zoneId: ZoneId, tokenId: string, deltaSteps: number): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind === 'break') return false

    const step = profile.value.paramSpec.weightStep
    const min = token.kind === 'lora' ? -2.0 : profile.value.paramSpec.minWeight
    const max = token.kind === 'lora' ? 2.0 : profile.value.paramSpec.maxWeight
    token.weight = clampWeight(token.weight + deltaSteps * step, min, max)
    return true
  }

  function setTokenWeight(zoneId: ZoneId, tokenId: string, weight: number): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind === 'break') return false

    const min = token.kind === 'lora' ? -2.0 : profile.value.paramSpec.minWeight
    const max = token.kind === 'lora' ? 2.0 : profile.value.paramSpec.maxWeight
    token.weight = clampWeight(weight, min, max)
    return true
  }

  function updateLoraToken(
    zoneId: ZoneId,
    tokenId: string,
    patch: { name?: string; weight?: number },
  ): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'lora') return false
    if (patch.name !== undefined) {
      token.name = patch.name.trim()
    }
    if (patch.weight !== undefined) {
      token.weight = clampWeight(patch.weight, -2.0, 2.0)
    }
    return true
  }

  // ---------------------------------------------------------------------------
  // Dynamic `{a|b|c}` option actions
  // ---------------------------------------------------------------------------
  function addDynamicOption(
    zoneId: ZoneId,
    tokenId: string,
    raw: string,
    zh?: string,
  ): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'dynamic') return false
    const cleaned = unescapeParentheses(raw).trim().replace(/\s+/g, ' ')
    if (!cleaned) return false
    token.options.push({
      id: createId('opt'),
      raw: cleaned,
      zh: zh ?? catalogStore.lookupZh(cleaned),
      muted: false,
    })
    return true
  }

  function updateDynamicOption(
    zoneId: ZoneId,
    tokenId: string,
    optionId: string,
    raw: string,
  ): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'dynamic') return false
    const opt = token.options.find((o) => o.id === optionId)
    if (!opt) return false
    const cleaned = unescapeParentheses(raw).trim().replace(/\s+/g, ' ')
    if (!cleaned) return false
    opt.raw = cleaned
    opt.zh = catalogStore.lookupZh(cleaned)
    return true
  }

  function toggleDynamicOptionMute(
    zoneId: ZoneId,
    tokenId: string,
    optionId: string,
  ): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'dynamic') return false
    const opt = token.options.find((o) => o.id === optionId)
    if (!opt) return false
    opt.muted = !opt.muted
    return true
  }

  function removeDynamicOption(
    zoneId: ZoneId,
    tokenId: string,
    optionId: string,
  ): boolean {
    const track = doc.value.tracks[zoneId]
    if (!track) return false
    const token = track.items.find((t) => t.id === tokenId)
    if (!token || token.kind !== 'dynamic') return false
    const idx = token.options.findIndex((o) => o.id === optionId)
    if (idx === -1) return false
    token.options.splice(idx, 1)
    return true
  }

  // ---------------------------------------------------------------------------
  // Zone ordering, muting & token drag-drop
  // ---------------------------------------------------------------------------
  function moveToken(
    fromZoneId: ZoneId,
    tokenId: string,
    toZoneId: ZoneId,
    toIndex?: number,
  ): boolean {
    const sourceTrack = doc.value.tracks[fromZoneId]
    const targetTrack = doc.value.tracks[toZoneId]
    if (!sourceTrack || !targetTrack) return false

    // Cross-zone dragging is allowed among positive zones; negative stays isolated
    const fromPolarity = getZonePolarity(profile.value, fromZoneId)
    const toPolarity = getZonePolarity(profile.value, toZoneId)
    if (fromPolarity !== toPolarity) return false

    const sourceIndex = sourceTrack.items.findIndex((t) => t.id === tokenId)
    if (sourceIndex === -1) return false

    const [moved] = sourceTrack.items.splice(sourceIndex, 1)
    if (!moved) return false

    const insertIndex =
      toIndex === undefined
        ? targetTrack.items.length
        : Math.min(Math.max(0, toIndex), targetTrack.items.length)
    targetTrack.items.splice(insertIndex, 0, moved)
    if (targetTrack.collapsed) {
      targetTrack.collapsed = false
    }
    return true
  }

  function reorderZones(fromZoneId: ZoneId, toZoneId: ZoneId): boolean {
    if (fromZoneId === toZoneId) return false
    const order = [...doc.value.zoneOrder]
    const fromIdx = order.indexOf(fromZoneId)
    const toIdx = order.indexOf(toZoneId)
    if (fromIdx === -1 || toIdx === -1) return false

    // Prevent mixing negative zone into positive order if desired? Actually allow reordering
    // within same polarity so negative stays clearly separated at the bottom.
    if (getZonePolarity(profile.value, fromZoneId) !== getZonePolarity(profile.value, toZoneId)) {
      return false
    }

    const [moved] = order.splice(fromIdx, 1)
    if (!moved) return false
    order.splice(toIdx, 0, moved)
    doc.value.zoneOrder = order
    return true
  }

  function moveZoneByDelta(zoneId: ZoneId, delta: -1 | 1): boolean {
    const polarity = getZonePolarity(profile.value, zoneId)
    if (!polarity) return false
    const samePolarityOrder = doc.value.zoneOrder.filter(
      (id) => getZonePolarity(profile.value, id) === polarity,
    )
    const pos = samePolarityOrder.indexOf(zoneId)
    const targetPos = pos + delta
    if (pos === -1 || targetPos < 0 || targetPos >= samePolarityOrder.length) {
      return false
    }
    const targetZoneId = samePolarityOrder[targetPos]!
    return reorderZones(zoneId, targetZoneId)
  }

  function toggleZoneMute(zoneId: ZoneId): void {
    const track = doc.value.tracks[zoneId]
    if (track) track.muted = !track.muted
  }

  function toggleZoneCollapse(zoneId: ZoneId): void {
    const track = doc.value.tracks[zoneId]
    if (track) track.collapsed = !track.collapsed
  }

  function setAllZonesCollapsed(collapsed: boolean): void {
    for (const zone of profile.value.zones) {
      const track = doc.value.tracks[zone.id]
      if (track) track.collapsed = collapsed
    }
  }

  function clearZone(zoneId: ZoneId): void {
    const track = doc.value.tracks[zoneId]
    if (track) track.items = []
  }

  function clearDocument(): void {
    const fresh = createEmptyPromptDocument(profile.value)
    if (!profile.value.supportsNegative) {
      fresh.tracks.negative.collapsed = true
    }
    doc.value = fresh
  }

  function resetForActiveProfile(): void {
    clearDocument()
    syntaxOptions.value = resolveEffectiveSyntaxOptions(profile.value, client.value)
  }

  function syncSyntaxOptionsForClient(): void {
    const resolved = resolveEffectiveSyntaxOptions(profile.value, client.value)
    syntaxOptions.value = {
      ...resolved,
      formatMode: syntaxOptions.value.formatMode,
      artistPrefixMode: syntaxOptions.value.artistPrefixMode,
      simplifySingleDynamicOption: syntaxOptions.value.simplifySingleDynamicOption,
    }
  }

  function resetZoneOrder(): void {
    doc.value.zoneOrder = [...profile.value.defaultZoneOrder]
  }

  // ---------------------------------------------------------------------------
  // Syntax options
  // ---------------------------------------------------------------------------
  function toggleFormatMode(): void {
    syntaxOptions.value.formatMode =
      syntaxOptions.value.formatMode === 'space' ? 'underscore' : 'space'
  }

  function setSyntaxOption<K extends keyof SyntaxOptions>(
    key: K,
    value: SyntaxOptions[K],
  ): void {
    syntaxOptions.value[key] = value
  }

  // ---------------------------------------------------------------------------
  // Linter navigation & one-click deduplication
  // ---------------------------------------------------------------------------
  function focusTokenLocation(zoneId: ZoneId, tokenId: string): void {
    const track = doc.value.tracks[zoneId]
    if (track?.collapsed) {
      track.collapsed = false
    }
    highlightedLocation.value = { zoneId, tokenId }
    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => {
      if (
        highlightedLocation.value?.zoneId === zoneId &&
        highlightedLocation.value?.tokenId === tokenId
      ) {
        highlightedLocation.value = null
      }
    }, 2600)
  }

  function clearHighlightedLocation(): void {
    highlightedLocation.value = null
    if (highlightTimer) {
      clearTimeout(highlightTimer)
      highlightTimer = null
    }
  }

  /**
   * Deduplicates all active occurrences of a given normalized tag key within a polarity,
   * preserving the first occurrence according to current `zoneOrder`.
   */
  function deduplicateTag(polarity: ZonePolarity, normalizedKey: string): number {
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist
    let keptFirst = false
    let removedCount = 0

    for (const zoneId of doc.value.zoneOrder) {
      if (getZonePolarity(profile.value, zoneId) !== polarity) continue
      const track = doc.value.tracks[zoneId]
      if (!track || track.muted) continue

      const nextItems: PromptTokenItem[] = []
      for (const item of track.items) {
        if (item.kind === 'tag' && !item.muted) {
          const key = normalizeTagKey(item.raw, whitelist)
          if (key === normalizedKey) {
            if (!keptFirst) {
              keptFirst = true
              nextItems.push(item)
            } else {
              removedCount += 1
            }
            continue
          }
        }
        nextItems.push(item)
      }
      if (nextItems.length !== track.items.length) {
        track.items = nextItems
      }
    }

    return removedCount
  }

  /**
   * Removes all duplicate active tags across both positive and negative polarities,
   * keeping the first occurrence of each normalized tag key.
   */
  function deduplicateAllTags(): number {
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist
    const seenByPolarity: Record<ZonePolarity, Set<string>> = {
      positive: new Set<string>(),
      negative: new Set<string>(),
    }
    let removedCount = 0

    for (const zoneId of doc.value.zoneOrder) {
      const polarity = getZonePolarity(profile.value, zoneId)
      if (!polarity) continue
      const track = doc.value.tracks[zoneId]
      if (!track || track.muted) continue

      const seen = seenByPolarity[polarity]
      const nextItems: PromptTokenItem[] = []
      for (const item of track.items) {
        if (item.kind === 'tag' && !item.muted) {
          const key = normalizeTagKey(item.raw, whitelist)
          if (key) {
            if (seen.has(key)) {
              removedCount += 1
              continue
            }
            seen.add(key)
          }
        }
        nextItems.push(item)
      }

      if (nextItems.length !== track.items.length) {
        track.items = nextItems
      }
    }

    return removedCount
  }

  // ---------------------------------------------------------------------------
  // Workspace hydration, rollback & preset application
  // ---------------------------------------------------------------------------
  function cloneTokenWithFreshIds(token: PromptTokenItem): PromptTokenItem {
    const copy = clonePlain(token)
    if (copy.kind === 'tag') {
      copy.id = createId('tag')
      return copy
    }
    if (copy.kind === 'dynamic') {
      copy.id = createId('dyn')
      copy.options = copy.options.map((o) => ({
        ...o,
        id: createId('opt'),
      }))
      return copy
    }
    if (copy.kind === 'break') {
      copy.id = createId('brk')
      return copy
    }
    copy.id = createId('lora')
    return copy
  }

  function replaceWorkspaceDocument(
    nextDoc: PromptDocument<ZoneId>,
    nextSyntax?: SyntaxOptions,
  ): void {
    const fresh = createEmptyPromptDocument(profile.value)
    const cloned = clonePlain(nextDoc)
    fresh.profileId = profile.value.id

    const validSet = new Set<ZoneId>(profile.value.defaultZoneOrder)
    const seen = new Set<ZoneId>()
    const order: ZoneId[] = []
    for (const z of cloned.zoneOrder) {
      if (validSet.has(z) && !seen.has(z)) {
        seen.add(z)
        order.push(z)
      }
    }
    for (const z of profile.value.defaultZoneOrder) {
      if (!seen.has(z)) {
        seen.add(z)
        order.push(z)
      }
    }
    fresh.zoneOrder = order

    for (const z of profile.value.defaultZoneOrder) {
      const src = cloned.tracks[z]
      if (src) {
        fresh.tracks[z] = {
          zoneId: z,
          items: src.items,
          muted: Boolean(src.muted),
          collapsed: Boolean(src.collapsed),
        }
      }
    }

    doc.value = fresh
    if (nextSyntax) {
      syntaxOptions.value = {
        ...profile.value.defaultSyntaxOptions,
        ...clonePlain(nextSyntax),
      }
    }
  }

  function applyPresetDocument(
    presetDoc: PromptDocument<ZoneId>,
    mode: 'replace' | 'append',
    includedZones?: ZoneId[],
  ): { appliedTokens: number } {
    const targetZones: ZoneId[] =
      includedZones && includedZones.length > 0
        ? includedZones.filter((z) => Boolean(doc.value.tracks[z]))
        : [...profile.value.defaultZoneOrder]

    let appliedTokens = 0
    const whitelist = syntaxOptions.value.preserveUnderscoreWhitelist

    if (mode === 'replace') {
      if (!includedZones || includedZones.length === 0) {
        // Full document replacement (preserve zoneOrder from preset)
        const freshDoc = clonePlain(presetDoc)
        for (const z of profile.value.defaultZoneOrder) {
          const track = freshDoc.tracks[z]
          if (track) {
            track.items = track.items.map(cloneTokenWithFreshIds)
            appliedTokens += track.items.length
          }
        }
        replaceWorkspaceDocument(freshDoc)
        return { appliedTokens }
      }

      // Partial zone replacement
      for (const zoneId of targetZones) {
        const srcTrack = presetDoc.tracks[zoneId]
        const dstTrack = doc.value.tracks[zoneId]
        if (!srcTrack || !dstTrack) continue
        dstTrack.items = srcTrack.items.map(cloneTokenWithFreshIds)
        dstTrack.muted = Boolean(srcTrack.muted)
        if (dstTrack.items.length > 0) {
          dstTrack.collapsed = false
        }
        appliedTokens += dstTrack.items.length
      }
      return { appliedTokens }
    }

    // Append mode: merge tokens into each target zone, skipping exact same-zone tag duplicates
    for (const zoneId of targetZones) {
      const srcTrack = presetDoc.tracks[zoneId]
      const dstTrack = doc.value.tracks[zoneId]
      if (!srcTrack || !dstTrack || srcTrack.items.length === 0) continue

      const existingKeys = new Set<string>()
      for (const existing of dstTrack.items) {
        if (existing.kind === 'tag') {
          existingKeys.add(normalizeTagKey(existing.raw, whitelist))
        }
      }

      for (const srcItem of srcTrack.items) {
        if (srcItem.kind === 'tag') {
          const key = normalizeTagKey(srcItem.raw, whitelist)
          if (existingKeys.has(key)) continue
          existingKeys.add(key)
        }
        dstTrack.items.push(cloneTokenWithFreshIds(srcItem))
        appliedTokens += 1
      }

      if (srcTrack.items.length > 0) {
        dstTrack.collapsed = false
      }
    }

    return { appliedTokens }
  }

  function importClassifiedItems(
    items: readonly ClassifiedTokenItem<ZoneId>[],
    mode: 'replace' | 'append',
    options?: { replacePositive?: boolean; replaceNegative?: boolean },
  ): { appliedTokens: number } {
    const incomingDoc = buildDocumentFromClassifiedItems(items, profile.value)
    if (mode === 'append') {
      const touchedZones = profile.value.defaultZoneOrder.filter(
        (z) => incomingDoc.tracks[z].items.length > 0,
      )
      return applyPresetDocument(incomingDoc, 'append', touchedZones)
    }

    const hasPos = items.some((i) => i.zoneId !== 'negative')
    const hasNeg = items.some((i) => i.zoneId === 'negative')
    const replacePositive = options?.replacePositive ?? hasPos
    const replaceNegative = options?.replaceNegative ?? hasNeg

    const includedZones: ZoneId[] = []
    if (replacePositive) {
      for (const z of profile.value.zones) {
        if (z.polarity === 'positive') includedZones.push(z.id)
      }
    }
    if (replaceNegative) {
      includedZones.push('negative')
    }

    if (includedZones.length === 0) {
      return { appliedTokens: 0 }
    }
    if (includedZones.length === profile.value.defaultZoneOrder.length) {
      return applyPresetDocument(incomingDoc, 'replace')
    }
    return applyPresetDocument(incomingDoc, 'replace', includedZones)
  }

  // ---------------------------------------------------------------------------
  // Quick starter preset tailored to the active model profile
  // ---------------------------------------------------------------------------
  function loadStarterTemplate(): void {
    clearDocument()
    for (const item of profile.value.starterTemplate) {
      addTagToken(item.zoneId, {
        raw: item.raw,
        zh: item.zh,
        weight: item.weight,
      })
    }
  }

  return {
    profile,
    client,
    doc,
    syntaxOptions,
    activeCatalogZoneId,
    searchQuery,
    searchCategoryFilter,
    highlightedLocation,
    orderedZoneDefs,
    positiveZoneDefs,
    negativeZoneDefs,
    selectedTagKeysByPolarity,
    catalogConflictResult,
    serializedOutput,
    lintReport,
    activeZoneSubGroups,
    activeZoneCatalogSummary,
    searchResults,
    documentStats,
    addTagToken,
    addCuratedEntry,
    addCatalogTag,
    findTagTokenLocation,
    recallTagByKey,
    addDynamicToken,
    addBreakToken,
    addLoraToken,
    removeToken,
    toggleTokenMute,
    updateTagRaw,
    stepTokenWeight,
    setTokenWeight,
    updateLoraToken,
    addDynamicOption,
    updateDynamicOption,
    toggleDynamicOptionMute,
    removeDynamicOption,
    moveToken,
    reorderZones,
    moveZoneByDelta,
    toggleZoneMute,
    toggleZoneCollapse,
    setAllZonesCollapsed,
    clearZone,
    clearDocument,
    resetForActiveProfile,
    syncSyntaxOptionsForClient,
    resetZoneOrder,
    toggleFormatMode,
    setSyntaxOption,
    focusTokenLocation,
    clearHighlightedLocation,
    deduplicateTag,
    deduplicateAllTags,
    replaceWorkspaceDocument,
    applyPresetDocument,
    importClassifiedItems,
    loadStarterTemplate,
  }
})
