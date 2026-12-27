import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ILLUSTRIOUS_ZONE_IDS, type DanbooruIndexEntry, type ZoneId } from '@/core'
import { useAppStore } from '@/stores/app'
import { buildNsfwCatalogFolder } from '@/utils/nsfwCatalog'
import { decodeDanbooruTsvBytes } from '@/utils/danbooruTsv'

const VALID_ZONES = new Set<string>(ILLUSTRIOUS_ZONE_IDS)

describe('NSFW 18+ option card & age-gate flow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts locked/hidden and requires explicit 18+ confirmation before unlocking', () => {
    const app = useAppStore()

    expect(app.nsfwCardEnabled).toBe(false)
    expect(app.nsfwAgeVerified).toBe(false)
    expect(app.ageGateModalOpen).toBe(false)

    // Requesting enable while unverified opens the 18+ modal instead of unlocking immediately
    app.requestEnableNsfwCard()
    expect(app.ageGateModalOpen).toBe(true)
    expect(app.nsfwCardEnabled).toBe(false)

    // Closing modal without confirming keeps it locked
    app.closeAgeGateModal()
    expect(app.ageGateModalOpen).toBe(false)
    expect(app.nsfwCardEnabled).toBe(false)

    // Confirming 18+ unlocks and enables the card
    app.requestEnableNsfwCard()
    app.confirmAgeGateAndEnableNsfw(false)
    expect(app.ageGateModalOpen).toBe(false)
    expect(app.nsfwAgeVerified).toBe(true)
    expect(app.nsfwCardEnabled).toBe(true)

    // Hiding without reset allows instant re-enable; re-locking requires 18+ confirmation again
    app.disableNsfwCard(false)
    expect(app.nsfwCardEnabled).toBe(false)
    expect(app.nsfwAgeVerified).toBe(true)

    app.disableNsfwCard(true)
    expect(app.nsfwAgeVerified).toBe(false)
    app.requestEnableNsfwCard()
    expect(app.ageGateModalOpen).toBe(true)
    expect(app.nsfwCardEnabled).toBe(false)
  })

  it('summarizes and categorizes NSFW tags into 5 groups with valid target zones and safety filtering', async () => {
    const gzPath = path.resolve(process.cwd(), 'public/data/danbooru-full.tsv.gz')
    const fullEntries = await decodeDanbooruTsvBytes(
      new Uint8Array(fs.readFileSync(gzPath)),
    )

    // Inject synthetic blocked tags to verify safety exclusion
    const withBlocked: DanbooruIndexEntry<ZoneId>[] = [
      ...fullEntries,
      { tag: 'loli_bikini', zh: 'blocked', category: 'general', zoneHint: 'appearance', frequency: 99999 },
      { tag: 'gore_nude', zh: 'blocked', category: 'general', zoneHint: 'appearance', frequency: 99999 },
      { tag: 'underage_lingerie', zh: 'blocked', category: 'general', zoneHint: 'appearance', frequency: 99999 },
    ]

    const folder = buildNsfwCatalogFolder(withBlocked)
    expect(folder.id).toBe('nsfw:root')
    expect(folder.summary).toBeTruthy()
    expect(folder.children?.length).toBe(5)
    expect(folder.totalCount).toBeGreaterThan(200)

    const allTags = new Set<string>()
    for (const group of folder.children!) {
      expect(group.summary && group.summary.length > 10).toBe(true)
      expect(group.leaves && group.leaves.length > 0).toBe(true)
      for (const leaf of group.leaves!) {
        expect(VALID_ZONES.has(leaf.zoneId)).toBe(true)
        allTags.add(leaf.tag)
      }
    }

    // Verify expected curated summary entries & full-index enrichments
    expect(allTags.has('nsfw')).toBe(true)
    expect(allTags.has('uncensored')).toBe(true)
    expect(allTags.has('lingerie')).toBe(true)
    expect(allTags.has('completely_nude')).toBe(true)
    expect(allTags.has('seductive_smile')).toBe(true)
    expect(allTags.has('onsen')).toBe(true)

    // Verify blocked tags were strictly filtered out
    expect(allTags.has('loli_bikini')).toBe(false)
    expect(allTags.has('gore_nude')).toBe(false)
    expect(allTags.has('underage_lingerie')).toBe(false)
  })
})
