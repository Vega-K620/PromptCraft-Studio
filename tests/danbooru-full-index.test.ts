import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  evaluateCatalogConflicts,
  type CuratedTagEntry,
  type ZoneId,
} from '@/core'
import {
  compileDanbooruIndex,
  searchCompiledDanbooruCatalog,
} from '@/utils/catalogSearch'
import { buildCatalogTree } from '@/utils/catalogTree'
import { decodeDanbooruTsvBytes } from '@/utils/danbooruTsv'

const curatedPath = path.resolve(process.cwd(), 'public/data/curated-zones.json')
const fullIndexPath = path.resolve(process.cwd(), 'public/data/danbooru-full.tsv.gz')

const curatedEntries = (
  JSON.parse(fs.readFileSync(curatedPath, 'utf8')) as {
    entries: CuratedTagEntry<ZoneId>[]
  }
).entries

describe('Full 100k+ Danbooru gzipped TSV index & high-speed search engine', () => {
  it('decodes public/data/danbooru-full.tsv.gz with 100k+ tags, artists, characters, and Chinese translations', async () => {
    const rawBytes = new Uint8Array(fs.readFileSync(fullIndexPath))
    const t0 = performance.now()
    const entries = await decodeDanbooruTsvBytes(rawBytes)
    const decodeMs = performance.now() - t0

    expect(entries.length).toBeGreaterThanOrEqual(100_000)

    const countsByCat = new Map<string, number>()
    let zhCount = 0
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!
      countsByCat.set(e.category, (countsByCat.get(e.category) ?? 0) + 1)
      if (e.zh) zhCount++
      if (i > 0) {
        expect(e.frequency).toBeLessThanOrEqual(entries[i - 1]!.frequency)
      }
    }

    expect(countsByCat.get('general') ?? 0).toBeGreaterThan(25_000)
    expect(countsByCat.get('artist') ?? 0).toBeGreaterThan(30_000)
    expect(countsByCat.get('character') ?? 0).toBeGreaterThan(25_000)
    expect(countsByCat.get('copyright') ?? 0).toBeGreaterThan(5_000)
    expect(zhCount).toBeGreaterThan(70_000)

    // Compile flat parallel search arrays and benchmark searches
    const tCompile0 = performance.now()
    const compiled = compileDanbooruIndex(entries)
    const compileMs = performance.now() - tCompile0
    expect(compiled.isFrequencySorted).toBe(true)

    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.appearance.items.push({
      id: 'tok_short',
      kind: 'tag',
      raw: 'short_hair',
      weight: 1,
      muted: false,
    })
    const conflicts = evaluateCatalogConflicts(
      curatedEntries,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )

    // 1. Artist search
    const tArtist0 = performance.now()
    const artistRes = searchCompiledDanbooruCatalog(
      compiled,
      'wlop',
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      conflicts,
      { limit: 40, categoryFilter: 'artist' },
    )
    const artistMs = performance.now() - tArtist0
    expect(artistRes.items[0]?.entry.tag).toBe('wlop')
    expect(artistRes.items[0]?.targetZoneId).toBe('artist_style')
    expect(artistRes.items.every((i) => i.entry.category === 'artist')).toBe(true)

    // 2. Chinese character & alias search
    const zhCharRes = searchCompiledDanbooruCatalog(
      compiled,
      '初音未来',
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      conflicts,
      { limit: 40, categoryFilter: 'character' },
    )
    expect(zhCharRes.items.some((i) => i.entry.tag === 'hatsune_miku')).toBe(true)

    // 3. Conflict & selected-hidden integration across 129k entries
    const hairRes = searchCompiledDanbooruCatalog(
      compiled,
      '长发',
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      conflicts,
      { limit: 40 },
    )
    const longHair = hairRes.items.find((i) => i.entry.tag === 'long_hair')
    expect(longHair).toBeDefined()
    expect(longHair?.state).toBe('conflicted_disabled')

    // 4. Worst-case 1-letter query speed check
    const tWorst0 = performance.now()
    const worstRes = searchCompiledDanbooruCatalog(
      compiled,
      'a',
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      conflicts,
      { limit: 40 },
    )
    const worstMs = performance.now() - tWorst0
    expect(worstRes.items.length).toBe(40)
    expect(worstRes.totalMatchedCount).toBeGreaterThan(50_000)

    console.info(
      `[Perf 129k tags] decode=${decodeMs.toFixed(1)}ms, compile=${compileMs.toFixed(1)}ms, artistQuery=${artistMs.toFixed(2)}ms, worstCase("a")=${worstMs.toFixed(2)}ms`,
    )
    expect(worstMs).toBeLessThan(200)

    // 5. Hierarchical file-tree builder verification across all 129k entries
    const tTree0 = performance.now()
    const tree = buildCatalogTree(curatedEntries, entries, ILLUSTRIOUS_COMFYUI_PROFILE)
    const treeMs = performance.now() - tTree0

    expect(tree.length).toBe(8)
    const artistZone = tree.find((z) => z.zoneId === 'artist_style')!
    expect(artistZone.totalCount).toBeGreaterThan(40_000)
    expect(artistZone.children?.some((c) => c.id === 'cur_root:artist_style')).toBe(true)
    expect(artistZone.children?.some((c) => c.id === 'db:artist_style:top_artists')).toBe(true)
    const artistAz = artistZone.children?.find((c) => c.id === 'db:artist_style:artists_az')
    expect(artistAz?.children?.length).toBeGreaterThanOrEqual(26)

    const appearanceZone = tree.find((z) => z.zoneId === 'appearance')!
    expect(appearanceZone.children?.some((c) => c.id === 'db:appearance:hair')).toBe(true)
    expect(appearanceZone.children?.some((c) => c.id === 'db:appearance:tops')).toBe(true)

    const charZone = tree.find((z) => z.zoneId === 'character')!
    expect(charZone.children?.some((c) => c.id === 'db:character:top_characters')).toBe(true)
    expect(charZone.children?.some((c) => c.id === 'db:character:top_copyrights')).toBe(true)

    console.info(`[Perf 129k tree] buildCatalogTree=${treeMs.toFixed(1)}ms`)
    expect(treeMs).toBeLessThan(500)
  })
})
