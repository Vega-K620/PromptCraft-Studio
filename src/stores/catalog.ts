import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import {
  normalizeTagKey,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'
import {
  compileDanbooruIndex,
  type CompiledDanbooruIndex,
} from '@/utils/catalogSearch'
import { buildCatalogTree, type CatalogTreeFolder } from '@/utils/catalogTree'
import { buildNsfwCatalogFolder } from '@/utils/nsfwCatalog'
import { decodeDanbooruTsvBytes } from '@/utils/danbooruTsv'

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
  // Use shallowRef to avoid deep Vue reactive Proxy overhead across 100k+ dictionary entries
  const curatedEntries = shallowRef<CuratedTagEntry<ZoneId>[]>([])
  const danbooruIndex = shallowRef<DanbooruIndexEntry<ZoneId>[]>([])
  const compiledIndex = shallowRef<CompiledDanbooruIndex<ZoneId>>(compileDanbooruIndex([]))
  const catalogTree = shallowRef<CatalogTreeFolder[]>([])
  const nsfwCatalogFolder = shallowRef<CatalogTreeFolder>(buildNsfwCatalogFolder([]))
  const zhLookupMap = shallowRef<Map<string, string>>(new Map())
  const indexSource = ref<'full' | 'seed' | 'custom'>('seed')
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  function rebuildDerivedIndexes(): void {
    const map = new Map<string, string>()
    const indexList = danbooruIndex.value
    for (let i = 0; i < indexList.length; i++) {
      const entry = indexList[i]!
      if (!entry.zh) continue
      const key = normalizeTagKey(entry.tag)
      if (key && !map.has(key)) {
        map.set(key, entry.zh)
      }
    }
    const curatedList = curatedEntries.value
    for (let i = 0; i < curatedList.length; i++) {
      const entry = curatedList[i]!
      if (!entry.zh) continue
      const key = normalizeTagKey(entry.tag)
      if (key) {
        map.set(key, entry.zh)
      }
    }
    zhLookupMap.value = map
    compiledIndex.value = compileDanbooruIndex(indexList)
    catalogTree.value = buildCatalogTree(curatedList, indexList)
    nsfwCatalogFolder.value = buildNsfwCatalogFolder(indexList)
  }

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
    source: 'full' | 'seed' | 'custom' = 'custom',
  ): void {
    curatedEntries.value = curated
    danbooruIndex.value = index
    indexSource.value = source
    rebuildDerivedIndexes()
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
      const [curatedRes, fullRes] = await Promise.all([
        fetch(`${normalizedPrefix}data/curated-zones.json`),
        fetch(`${normalizedPrefix}data/danbooru-full.tsv.gz`).catch(() => null),
      ])

      if (!curatedRes.ok) {
        throw new Error(`Failed to load curated-zones.json (HTTP ${curatedRes.status})`)
      }

      const curatedJson = (await curatedRes.json()) as CuratedCatalogPayload
      curatedEntries.value = extractEntries<CuratedTagEntry<ZoneId>>(curatedJson)

      if (fullRes && fullRes.ok) {
        const bytes = new Uint8Array(await fullRes.arrayBuffer())
        const parsed = await decodeDanbooruTsvBytes(bytes)
        if (parsed.length > 0) {
          danbooruIndex.value = parsed
          indexSource.value = 'full'
        } else {
          throw new Error('Parsed danbooru-full.tsv.gz is empty.')
        }
      } else {
        // Fallback to lightweight seed JSON index
        const indexRes = await fetch(`${normalizedPrefix}data/danbooru-index.json`)
        if (!indexRes.ok) {
          throw new Error(`Failed to load danbooru-index.json (HTTP ${indexRes.status})`)
        }
        const indexJson = (await indexRes.json()) as DanbooruIndexPayload
        danbooruIndex.value = extractEntries<DanbooruIndexEntry<ZoneId>>(indexJson)
        indexSource.value = 'seed'
      }

      rebuildDerivedIndexes()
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
    compiledIndex,
    catalogTree,
    nsfwCatalogFolder,
    indexSource,
    loaded,
    loading,
    error,
    curatedByZone,
    setCatalogData,
    loadCatalogs,
    lookupZh,
  }
})
