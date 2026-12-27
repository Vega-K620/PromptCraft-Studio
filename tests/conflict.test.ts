import { describe, expect, it } from 'vitest'
import {
  evaluateCatalogConflicts,
  evaluateZoneCatalogConflicts,
} from '../src/core/conflict'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  type CuratedTagEntry,
} from '../src/core/types'

const SAMPLE_CATALOG: CuratedTagEntry[] = [
  {
    id: 'hair_long',
    tag: 'long_hair',
    zh: '长发',
    zoneId: 'appearance',
    subGroupId: 'hair_length',
    subGroupLabel: '发长',
    mutexGroup: 'hair_length',
  },
  {
    id: 'hair_short',
    tag: 'short_hair',
    zh: '短发',
    zoneId: 'appearance',
    subGroupId: 'hair_length',
    subGroupLabel: '发长',
    mutexGroup: 'hair_length',
  },
  {
    id: 'hair_medium',
    tag: 'medium_hair',
    zh: '中长发',
    zoneId: 'appearance',
    subGroupId: 'hair_length',
    subGroupLabel: '发长',
    mutexGroup: 'hair_length',
  },
  {
    id: 'scene_indoors',
    tag: 'indoors',
    zh: '室内',
    zoneId: 'scene_lighting',
    subGroupId: 'setting',
    subGroupLabel: '场景',
    conflicts: ['outdoors', 'blue_sky'],
  },
  {
    id: 'scene_outdoors',
    tag: 'outdoors',
    zh: '室外',
    zoneId: 'scene_lighting',
    subGroupId: 'setting',
    subGroupLabel: '场景',
    // Intentionally omit `conflicts: ['indoors']` to verify bidirectional symmetry!
  },
  {
    id: 'scene_blue_sky',
    tag: 'blue_sky',
    zh: '蓝天',
    zoneId: 'scene_lighting',
    subGroupId: 'sky',
    subGroupLabel: '天空',
  },
  {
    id: 'scene_night',
    tag: 'night',
    zh: '夜晚',
    zoneId: 'scene_lighting',
    subGroupId: 'time',
    subGroupLabel: '时段',
    conflicts: ['daytime', 'blue_sky'],
  },
  {
    id: 'expr_kaomoji',
    tag: '>_<',
    zh: '眯眼表情',
    zoneId: 'action_expression',
    subGroupId: 'expression',
    subGroupLabel: '表情',
  },
  {
    id: 'neg_short_hair',
    tag: 'short_hair',
    zh: '短发（负面）',
    zoneId: 'negative',
    subGroupId: 'neg_appearance',
    subGroupLabel: '负面外貌',
  },
]

describe('Conflict & catalog visibility engine', () => {
  it('hides selected tags via normalized key matching and restores them on deletion', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    // User selects with space formatting & uppercase — must still match `long_hair`
    doc.tracks.appearance.items.push({
      id: 't1',
      kind: 'tag',
      raw: 'Long Hair',
      zh: '长发',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.action_expression.items.push({
      id: 't2',
      kind: 'tag',
      raw: '>_<',
      weight: 1.0,
      muted: false,
    })

    const res1 = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )
    expect(res1.byId.get('hair_long')?.state).toBe('selected_hidden')
    expect(res1.byId.get('expr_kaomoji')?.state).toBe('selected_hidden')

    // Delete `Long Hair` -> immediately restored to `available`
    doc.tracks.appearance.items = []
    const res2 = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )
    expect(res2.byId.get('hair_long')?.state).toBe('available')
    expect(res2.byId.get('hair_short')?.state).toBe('available')
  })

  it('disables mutexGroup siblings with detailed conflict reasons', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.appearance.items.push({
      id: 't_long',
      kind: 'tag',
      raw: 'long_hair',
      zh: '长发',
      weight: 1.0,
      muted: false,
    })

    const zoneStates = evaluateZoneCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
      'appearance',
    )
    const shortState = zoneStates.find((s) => s.entry.id === 'hair_short')
    const mediumState = zoneStates.find((s) => s.entry.id === 'hair_medium')

    expect(shortState?.state).toBe('conflicted_disabled')
    expect(shortState?.conflictReasons).toEqual([
      {
        tag: 'long_hair',
        normalizedKey: 'long_hair',
        zh: '长发',
        reasonType: 'mutex',
        mutexGroup: 'hair_length',
        sourceZoneId: 'appearance',
        sourceTokenId: 't_long',
      },
    ])
    expect(mediumState?.state).toBe('conflicted_disabled')
  })

  it('computes explicit conflicts symmetrically in both directions and against hand-typed tags', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    // `outdoors` does NOT declare `conflicts`, only `indoors` declares `conflicts: ['outdoors']`.
    // Selecting `outdoors` must symmetrically disable `indoors`!
    doc.tracks.scene_lighting.items.push({
      id: 't_out',
      kind: 'tag',
      raw: 'outdoors',
      zh: '室外',
      weight: 1.0,
      muted: false,
    })
    // Hand-typed `daytime` (not in catalog!) conflicts with catalog entry `night`
    doc.tracks.scene_lighting.items.push({
      id: 't_day',
      kind: 'tag',
      raw: 'daytime',
      weight: 1.0,
      muted: false,
    })

    const res = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )

    const indoors = res.byId.get('scene_indoors')
    expect(indoors?.state).toBe('conflicted_disabled')
    expect(indoors?.conflictReasons).toHaveLength(1)
    expect(indoors?.conflictReasons[0]).toMatchObject({
      tag: 'outdoors',
      normalizedKey: 'outdoors',
      reasonType: 'explicit',
      sourceTokenId: 't_out',
    })

    const night = res.byId.get('scene_night')
    expect(night?.state).toBe('conflicted_disabled')
    expect(night?.conflictReasons[0]).toMatchObject({
      tag: 'daytime',
      normalizedKey: 'daytime',
      reasonType: 'explicit',
      sourceTokenId: 't_day',
    })
  })

  it('releases conflict locks immediately on token mute or whole-zone mute while keeping the muted tag hidden', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.appearance.items.push({
      id: 't_long',
      kind: 'tag',
      raw: 'long_hair',
      zh: '长发',
      weight: 1.0,
      muted: true, // Token muted!
    })
    doc.tracks.scene_lighting.items.push({
      id: 't_in',
      kind: 'tag',
      raw: 'indoors',
      zh: '室内',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.scene_lighting.muted = true // Whole zone muted!

    const res = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )

    // Muted tags remain hidden in candidate pool
    expect(res.byId.get('hair_long')?.state).toBe('selected_hidden')
    expect(res.byId.get('scene_indoors')?.state).toBe('selected_hidden')

    // Their mutex & explicit conflict locks are released!
    expect(res.byId.get('hair_short')?.state).toBe('available')
    expect(res.byId.get('hair_medium')?.state).toBe('available')
    expect(res.byId.get('scene_outdoors')?.state).toBe('available')
    expect(res.byId.get('scene_blue_sky')?.state).toBe('available')

    // Unmute token -> lock re-engages
    doc.tracks.appearance.items[0]!.muted = false
    const resUnmuted = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )
    expect(resUnmuted.byId.get('hair_short')?.state).toBe('conflicted_disabled')
  })

  it('isolates positive and negative polarities so negative tags never hide or lock positive candidates', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.negative.items.push({
      id: 'n1',
      kind: 'tag',
      raw: 'short_hair',
      weight: 1.0,
      muted: false,
    })

    const res = evaluateCatalogConflicts(
      SAMPLE_CATALOG,
      doc,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )

    // Negative catalog entry is hidden
    expect(res.byId.get('neg_short_hair')?.state).toBe('selected_hidden')
    // Positive catalog entries are untouched
    expect(res.byId.get('hair_short')?.state).toBe('available')
    expect(res.byId.get('hair_long')?.state).toBe('available')
  })
})
