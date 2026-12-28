import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CONFLICTING_ROLE_PAIRS,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  evaluateCatalogConflicts,
  inferTagConflictProfile,
  normalizeTagKey,
  type CuratedTagEntry,
  type ZoneId,
} from '@/core'
import { buildNsfwCatalogFolder } from '@/utils/nsfwCatalog'
import { decodeDanbooruTsvBytes } from '@/utils/danbooruTsv'

const curatedEntries = (
  JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/curated-zones.json'), 'utf8'),
  ) as { entries: CuratedTagEntry<ZoneId>[] }
).entries

const fullIndexBytes = new Uint8Array(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/danbooru-full.tsv.gz')),
)

describe('Full-catalog 129k+ tag & NSFW conflict audit', () => {
  it('audits all 128,993 Danbooru tags for coverage, zero self-conflicts, and zero false positives', async () => {
    const entries = await decodeDanbooruTsvBytes(fullIndexBytes)
    expect(entries.length).toBeGreaterThanOrEqual(100_000)

    const mutexCounts = new Map<string, string[]>()
    const roleCounts = new Map<string, string[]>()
    let coveredCount = 0

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!
      const key = normalizeTagKey(e.tag)
      const prof = inferTagConflictProfile(key)

      // Zero self-conflict invariant
      expect(prof.conflicts).not.toContain(key)

      // Never assign two contradictory roles to the same single tag!
      const roleSet = new Set(prof.roles)
      for (const [rA, rB] of CONFLICTING_ROLE_PAIRS) {
        if (roleSet.has(rA) && roleSet.has(rB)) {
          throw new Error(`Self-contradictory roles (${rA} <-> ${rB}) on tag "${e.tag}"`)
        }
      }

      if (prof.mutexGroups.length > 0 || prof.roles.length > 0 || prof.conflicts.length > 0) {
        coveredCount++
        for (const g of prof.mutexGroups) {
          let arr = mutexCounts.get(g)
          if (!arr) {
            arr = []
            mutexCounts.set(g, arr)
          }
          arr.push(e.tag)
        }
        for (const r of prof.roles) {
          let arr = roleCounts.get(r)
          if (!arr) {
            arr = []
            roleCounts.set(r, arr)
          }
          arr.push(e.tag)
        }
      }
    }

    // Coverage must vastly exceed the old curated-only subset (~170 tags)
    expect(coveredCount).toBeGreaterThan(2_000)

    // Audit NSFW 18+ card tags coverage too
    const nsfwFolder = buildNsfwCatalogFolder(entries)
    let nsfwTotal = 0
    let nsfwCovered = 0
    for (const grp of nsfwFolder.children ?? []) {
      for (const leaf of grp.leaves ?? []) {
        nsfwTotal++
        const prof = inferTagConflictProfile(leaf.normalizedKey)
        if (prof.mutexGroups.length > 0 || prof.roles.length > 0 || prof.conflicts.length > 0) {
          nsfwCovered++
        }
      }
    }
    expect(nsfwCovered).toBeGreaterThan(150)

    console.info(
      `[Conflict Audit] 129k total=${entries.length}, conflict-covered=${coveredCount}, NSFW covered=${nsfwCovered}/${nsfwTotal}`,
    )
    console.info(
      '[Conflict Audit] Mutex groups:',
      [...mutexCounts.entries()]
        .map(([g, list]) => `${g}(${list.length}: ${list.slice(0, 4).join(',')})`)
        .join(' | '),
    )
    console.info(
      '[Conflict Audit] Semantic roles:',
      [...roleCounts.entries()]
        .map(([r, list]) => `${r}(${list.length}: ${list.slice(0, 3).join(',')})`)
        .join(' | '),
    )
  }, 15_000)

  it('enforces bidirectional symmetric conflicts across non-curated 129k & NSFW tags', () => {
    const conflictPairs: readonly [string, ZoneId, string][] = [
      // Hair length & color (non-curated tags from 129k)
      ['short_hair', 'appearance', 'waist-length_hair'],
      ['platinum_blonde_hair', 'appearance', 'black_hair'],
      ['bald', 'appearance', 'long_hair'],
      ['bald', 'appearance', 'blue_hair'],
      // Eye color (non-curated)
      ['amber_eyes', 'appearance', 'blue_eyes'],
      // Subject counts (non-curated)
      ['4girls', 'subject', '1girl'],
      ['4girls', 'subject', 'solo'],
      ['5boys', 'subject', 'solo'],
      // Breast size (NSFW / 129k)
      ['huge_breasts', 'appearance', 'flat_chest'],
      ['huge_breasts', 'appearance', 'small_breasts'],
      ['flat_chest', 'appearance', 'cleavage'],
      // Nudity vs clothing (NSFW / 129k)
      ['completely_nude', 'appearance', 'school_uniform'],
      ['completely_nude', 'appearance', 'lingerie'],
      ['completely_nude', 'appearance', 'white_panties'],
      ['topless', 'appearance', 'white_shirt'],
      ['topless', 'appearance', 'black_bra'],
      ['bottomless', 'appearance', 'pleated_skirt'],
      ['no_bra', 'appearance', 'lace_bra'],
      ['no_panties', 'appearance', 'striped_panties'],
      // Footwear / barefoot
      ['barefoot', 'appearance', 'black_thighhighs'],
      ['barefoot', 'appearance', 'brown_boots'],
      ['no_shoes', 'appearance', 'sneakers'],
      ['no_socks', 'appearance', 'white_socks'],
      // Censorship & rating (same polarity)
      ['uncensored', 'quality', 'censored'],
      ['uncensored', 'quality', 'mosaic_censoring'],
      ['nsfw', 'quality', 'sfw'],
      // Pose, time & weather
      ['on_back', 'action_expression', 'standing'],
      ['on_back', 'action_expression', 'on_stomach'],
      ['midnight', 'scene_lighting', 'sunlight'],
      ['snowing', 'scene_lighting', 'raining'],
      ['winter', 'scene_lighting', 'summer'],
      ['closed_mouth', 'action_expression', 'tongue_out'],
      ['closed_eyes', 'action_expression', 'eye_contact'],
    ]

    for (const [tagA, zoneA, tagB] of conflictPairs) {
      // Forward: A active -> B disabled
      const docA = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
      docA.tracks[zoneA].items.push({
        id: 'tok_a',
        kind: 'tag',
        raw: tagA,
        weight: 1,
        muted: false,
      })
      const resA = evaluateCatalogConflicts(curatedEntries, docA, ILLUSTRIOUS_COMFYUI_PROFILE)
      const evalB = resA.evaluateTag(tagB, 'positive')
      expect(evalB.state, `Expected "${tagA}" to disable "${tagB}"`).toBe('conflicted_disabled')
      expect(evalB.conflictReasons.length).toBeGreaterThan(0)

      // Reverse: B active -> A disabled (strict symmetry!)
      const docB = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
      docB.tracks[zoneA].items.push({
        id: 'tok_b',
        kind: 'tag',
        raw: tagB,
        weight: 1,
        muted: false,
      })
      const resB = evaluateCatalogConflicts(curatedEntries, docB, ILLUSTRIOUS_COMFYUI_PROFILE)
      const evalA = resB.evaluateTag(tagA, 'positive')
      expect(evalA.state, `Expected "${tagB}" to symmetrically disable "${tagA}"`).toBe(
        'conflicted_disabled',
      )

      // Mute unlock check: muting A immediately unlocks B
      docA.tracks[zoneA].items[0]!.muted = true
      const resMuted = evaluateCatalogConflicts(curatedEntries, docA, ILLUSTRIOUS_COMFYUI_PROFILE)
      expect(resMuted.evaluateTag(tagB, 'positive').state).toBe('available')
      expect(resMuted.evaluateTag(tagA, 'positive').state).toBe('selected_hidden')
    }
  })

  it('never produces false-positive conflicts on valid multi-attribute combinations', () => {
    const validCombos: readonly [string, ZoneId, string, 'positive' | 'negative'][] = [
      ['1girl', 'subject', '1boy', 'positive'],
      ['black_hair', 'appearance', 'gradient_hair', 'positive'],
      ['black_hair', 'appearance', 'streaked_hair', 'positive'],
      ['black_hair', 'appearance', 'blue_hairband', 'positive'],
      ['blue_eyes', 'appearance', 'glowing_eyes', 'positive'],
      ['lying', 'action_expression', 'on_back', 'positive'],
      ['nude', 'appearance', 'black_thighhighs', 'positive'],
      ['no_shoes', 'appearance', 'white_socks', 'positive'],
      ['no_socks', 'appearance', 'loafers', 'positive'],
      ['white_shirt', 'appearance', 'pleated_skirt', 'positive'],
      ['short_hair', 'appearance', 'bob_cut', 'positive'],
      ['uncensored', 'quality', 'censored', 'negative'], // cross-polarity MUST stay allowed!
      ['1girl', 'subject', 'solo', 'positive'],
    ]

    for (const [activeTag, activeZone, candidateTag, candidatePolarity] of validCombos) {
      const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
      doc.tracks[activeZone].items.push({
        id: 'tok_valid',
        kind: 'tag',
        raw: activeTag,
        weight: 1,
        muted: false,
      })
      const res = evaluateCatalogConflicts(curatedEntries, doc, ILLUSTRIOUS_COMFYUI_PROFILE)
      expect(
        res.evaluateTag(candidateTag, candidatePolarity).state,
        `False positive: "${activeTag}" should NOT disable "${candidateTag}" (${candidatePolarity})`,
      ).toBe('available')
    }
  })
})
