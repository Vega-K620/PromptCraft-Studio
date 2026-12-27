import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  normalizeTagKey,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'

interface CuratedCatalogPayload {
  version?: string
  profileId?: string
  entries: CuratedTagEntry<ZoneId>[]
}

interface DanbooruIndexPayload {
  version?: string
  profileId?: string
  entries: DanbooruIndexEntry<ZoneId>[]
}

function extractEntries<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[]
  }
  if (
    payload &&
    typeof payload === 'object' &&
    'entries' in payload &&
    Array.isArray((payload as { entries: unknown }).entries)
  ) {
    return (payload as { entries: T[] }).entries
  }
  throw new Error('Invalid catalog JSON payload: expected an array or `{ entries: [...] }`.')
}

export const useCatalogStore = defineStore('catalog', () => {
  const curatedEntries = ref<CuratedTagEntry<ZoneId>[]>([])
  const danbooruIndex = ref<DanbooruIndexEntry<ZoneId>[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const zhLookupMap = computed<Map<string, string>>(() => {
    const map = new Map<string, string>()
    for (const entry of danbooruIndex.value) {
      const key = normalizeTagKey(entry.tag)
      if (key && !map.has(key)) {
        map.set(key, entry.zh)
      }
    }
    for (const entry of curatedEntries.value) {
      const key = normalizeTagKey(entry.tag)
      if (key) {
        map.set(key, entry.zh)
      }
    }
    return map
  })

  const curatedByZone = computed<Map<ZoneId, CuratedTagEntry<ZoneId>[]>>(() => {
    const map = new Map<ZoneId, CuratedTagEntry<ZoneId>[]>()
    for (const entry of curatedEntries.value) {
      const list = map.get(entry.zoneId)
      if (list) {
        list.push(entry)
      } else {
        map.set(entry.zoneId, [entry])
      }
    }
    return map
  })

  function setCatalogData(
    curated: CuratedTagEntry<ZoneId>[],
    index: DanbooruIndexEntry<ZoneId>[],
  ): void {
    curatedEntries.value = curated
    danbooruIndex.value = index
    loaded.value = true
    loading.value = false
    error.value = null
  }

  async function loadCatalogs(baseUrl?: string): Promise<void> {
    if (loaded.value || loading.value) return
    loading.value = true
    error.value = null

    const prefix =
      baseUrl ?? (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/')
    const normalizedPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`

    try {
      const [curatedRes, indexRes] = await Promise.all([
        fetch(`${normalizedPrefix}data/curated-zones.json`),
        fetch(`${normalizedPrefix}data/danbooru-index.json`),
      ])

      if (!curatedRes.ok) {
        throw new Error(`Failed to load curated-zones.json (HTTP ${curatedRes.status})`)
      }
      if (!indexRes.ok) {
        throw new Error(`Failed to load danbooru-index.json (HTTP ${indexRes.status})`)
      }

      const [curatedJson, indexJson] = (await Promise.all([
        curatedRes.json(),
        indexRes.json(),
      ])) as [CuratedCatalogPayload, DanbooruIndexPayload]

      curatedEntries.value = extractEntries<CuratedTagEntry<ZoneId>>(curatedJson)
      danbooruIndex.value = extractEntries<DanbooruIndexEntry<ZoneId>>(indexJson)
      loaded.value = true
    } catch (err) {
      error.value = err instanceof Error ? err.message : '词库数据加载失败'
    } finally {
      loading.value = false
    }
  }

  function lookupZh(rawTag: string): string | undefined {
    const key = normalizeTagKey(rawTag)
    if (!key) return undefined
    return zhLookupMap.value.get(key)
  }

  return {
    curatedEntries,
    danbooruIndex,
    loaded,
    loading,
    error,
    curatedByZone,
    setCatalogData,
    loadCatalogs,
    lookupZh,
  }
})
