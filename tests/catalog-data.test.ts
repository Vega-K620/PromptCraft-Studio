import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  ILLUSTRIOUS_ZONE_IDS,
  createEmptyPromptDocument,
  evaluateCatalogConflicts,
  normalizeTagKey,
  type CuratedTagEntry,
  type DanbooruIndexEntry,
  type ZoneId,
} from '@/core'

const curatedPath = path.resolve(process.cwd(), 'public/data/curated-zones.json')
const indexPath = path.resolve(process.cwd(), 'public/data/danbooru-index.json')

const curatedPayload = JSON.parse(fs.readFileSync(curatedPath, 'utf8')) as {
  version: string
  profileId: string
  entries: CuratedTagEntry<ZoneId>[]
}

const indexPayload = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as {
  version: string
  profileId: string
  entries: DanbooruIndexEntry<ZoneId>[]
}

const VALID_ZONES = new Set<string>(ILLUSTRIOUS_ZONE_IDS)
const VALID_CATEGORIES = new Set([
  'general',
  'artist',
  'character',
  'copyright',
  'meta',
  'quality',
])

describe('public/data static catalog integrity', () => {
  it('validates curated-zones.json schema, uniqueness, and 8-zone coverage', () => {
    expect(curatedPayload.profileId).toBe('illustrious-comfyui')
    expect(Array.isArray(curatedPayload.entries)).toBe(true)
    expect(curatedPayload.entries.length).toBeGreaterThanOrEqual(200)

    const seenIds = new Set<string>()
    const zonesCovered = new Set<string>()
    const subGroupsPerZone = new Map<string, Set<string>>()

    for (const entry of curatedPayload.entries) {
      expect(entry.id.trim().length).toBeGreaterThan(0)
      expect(seenIds.has(entry.id)).toBe(false)
      seenIds.add(entry.id)

      expect(entry.tag.trim().length).toBeGreaterThan(0)
      expect(entry.zh.trim().length).toBeGreaterThan(0)
      expect(VALID_ZONES.has(entry.zoneId)).toBe(true)
      expect(entry.subGroupId.trim().length).toBeGreaterThan(0)
      expect(entry.subGroupLabel.trim().length).toBeGreaterThan(0)

      zonesCovered.add(entry.zoneId)
      if (!subGroupsPerZone.has(entry.zoneId)) {
        subGroupsPerZone.set(entry.zoneId, new Set())
      }
      subGroupsPerZone.get(entry.zoneId)!.add(entry.subGroupId)

      if (entry.conflicts) {
        expect(Array.isArray(entry.conflicts)).toBe(true)
        for (const c of entry.conflicts) {
          expect(normalizeTagKey(c).length).toBeGreaterThan(0)
        }
      }
    }

    for (const zoneId of ILLUSTRIOUS_ZONE_IDS) {
      expect(zonesCovered.has(zoneId)).toBe(true)
      expect(subGroupsPerZone.get(zoneId)!.size).toBeGreaterThanOrEqual(3)
    }
  })

  it('validates danbooru-index.json schema, deduplication, and bilingual metadata', () => {
    expect(indexPayload.profileId).toBe('illustrious-comfyui')
    expect(Array.isArray(indexPayload.entries)).toBe(true)
    expect(indexPayload.entries.length).toBeGreaterThanOrEqual(400)

    const seenTags = new Set<string>()
    for (const entry of indexPayload.entries) {
      const key = entry.tag.toLowerCase()
      expect(key.length).toBeGreaterThan(0)
      expect(seenTags.has(key)).toBe(false)
      seenTags.add(key)

      expect(entry.zh.trim().length).toBeGreaterThan(0)
      expect(VALID_CATEGORIES.has(entry.category)).toBe(true)
      expect(VALID_ZONES.has(entry.zoneHint)).toBe(true)
      expect(entry.frequency).toBeGreaterThan(0)
    }
  })

  it('enforces real mutex and bidirectional explicit conflicts on curated-zones.json', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.appearance.items.push({
      id: 't1',
      kind: 'tag',
      raw: 'long_hair',
      weight: 1,
      muted: false,
    })
    doc.tracks.subject.items.push({
      id: 't2',
      kind: 'tag',
      raw: '2girls',
      weight: 1,
      muted: false,
    })
    doc.tracks.action_expression.items.push({
      id: 't3',
      kind: 'tag',
      raw: 'closed_eyes',
      weight: 1,
      muted: false,
    })

    const result = evaluateCatalogConflicts(
      curatedPayload.entries,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )

    // Selected items are hidden
    expect(result.byId.get('ap_long_hair')?.state).toBe('selected_hidden')
    expect(result.byId.get('s_2girls')?.state).toBe('selected_hidden')
    expect(result.byId.get('ae_closed_eyes')?.state).toBe('selected_hidden')

    // Same mutexGroup items are disabled
    expect(result.byId.get('ap_short_hair')?.state).toBe('conflicted_disabled')
    expect(result.byId.get('s_1girl')?.state).toBe('conflicted_disabled')

    // Explicit cross-group conflicts are disabled
    expect(result.byId.get('ap_bob_cut')?.state).toBe('conflicted_disabled')
    expect(result.byId.get('s_solo')?.state).toBe('conflicted_disabled')
    expect(result.byId.get('ae_looking_at_viewer')?.state).toBe('conflicted_disabled')
  })
})
