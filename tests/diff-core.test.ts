import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  diffSnapshots,
  type WorkspaceSnapshot,
  type ZoneId,
} from '@/core'

function makeBaseSnapshot(
  id: string,
  name: string,
): WorkspaceSnapshot<ZoneId> {
  const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
  doc.tracks.quality.items = [
    {
      id: 'tok_1',
      kind: 'tag',
      raw: 'masterpiece',
      zh: '杰作',
      weight: 1.0,
      muted: false,
    },
    {
      id: 'tok_2',
      kind: 'tag',
      raw: 'best_quality',
      zh: '最佳画质',
      weight: 1.0,
      muted: false,
    },
  ]
  doc.tracks.scene_lighting.items = [
    {
      id: 'tok_3',
      kind: 'tag',
      raw: 'cinematic_lighting',
      zh: '电影光影',
      weight: 1.1,
      muted: false,
    },
    {
      id: 'tok_dyn',
      kind: 'dynamic',
      options: [
        { id: 'opt_1', raw: 'day', muted: false },
        { id: 'opt_2', raw: 'night', muted: false },
      ],
      weight: 1.0,
      muted: false,
    },
    {
      id: 'tok_lora',
      kind: 'lora',
      name: 'style_cel_v2',
      weight: 0.75,
      muted: false,
    },
  ]
  doc.tracks.negative.items = [
    {
      id: 'tok_neg_1',
      kind: 'tag',
      raw: 'worst_quality',
      weight: 1.0,
      muted: false,
    },
  ]

  return {
    id,
    name,
    createdAt: 1700000000000,
    profileId: ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    syntaxOptions: { ...DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS },
    params: { ...ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams },
  }
}

describe('src/core/diff — diffSnapshots', () => {
  it('reports identical snapshots with zero changes', () => {
    const snapA = makeBaseSnapshot('snap_a', 'Baseline')
    const snapB = makeBaseSnapshot('snap_b', 'Copy')

    const report = diffSnapshots(snapA, snapB, ILLUSTRIOUS_COMFYUI_PROFILE)

    expect(report.summary.isIdentical).toBe(true)
    expect(report.summary.totalChanges).toBe(0)
    expect(report.zoneOrderDiff.changed).toBe(false)
    expect(report.compiled.positiveChanged).toBe(false)
    expect(report.compiled.negativeChanged).toBe(false)
  })

  it('detects added, removed, weight-changed, muted, and reordered tokens across zones', () => {
    const snapA = makeBaseSnapshot('snap_a', 'v1')
    const snapB = makeBaseSnapshot('snap_b', 'v2')

    // Quality: remove best_quality, add very_aesthetic, mute masterpiece
    snapB.doc.tracks.quality.items = [
      {
        id: 'tok_1_new',
        kind: 'tag',
        raw: 'masterpiece',
        zh: '杰作',
        weight: 1.0,
        muted: true,
      },
      {
        id: 'tok_add',
        kind: 'tag',
        raw: 'very_aesthetic',
        weight: 1.05,
        muted: false,
      },
    ]

    // Scene lighting: bump cinematic_lighting weight 1.1 -> 1.25, mute dynamic option, change LoRA weight
    snapB.doc.tracks.scene_lighting.items = [
      {
        id: 'tok_3',
        kind: 'tag',
        raw: 'cinematic_lighting',
        zh: '电影光影',
        weight: 1.25,
        muted: false,
      },
      {
        id: 'tok_dyn',
        kind: 'dynamic',
        options: [
          { id: 'opt_1', raw: 'day', muted: false },
          { id: 'opt_2', raw: 'night', muted: true },
          { id: 'opt_3', raw: 'sunset', muted: false },
        ],
        weight: 1.0,
        muted: false,
      },
      {
        id: 'tok_lora',
        kind: 'lora',
        name: 'style_cel_v2',
        weight: 0.9,
        muted: false,
      },
    ]

    // Whole-zone mute toggle on negative
    snapB.doc.tracks.negative.muted = true

    const report = diffSnapshots(snapA, snapB, ILLUSTRIOUS_COMFYUI_PROFILE)

    expect(report.summary.isIdentical).toBe(false)
    expect(report.summary.addedTokens).toBe(1)
    expect(report.summary.removedTokens).toBe(1)
    expect(report.summary.modifiedTokens).toBe(4) // masterpiece mute, cinematic weight, dynamic options, lora weight
    expect(report.summary.zoneMuteChanges).toBe(1)

    const qualityDiff = report.zoneDiffs.find((z) => z.zoneId === 'quality')!
    expect(qualityDiff.addedCount).toBe(1)
    expect(qualityDiff.removedCount).toBe(1)
    expect(qualityDiff.modifiedCount).toBe(1)

    const masterpieceEntry = qualityDiff.tokens.find((t) => t.label === 'masterpiece')!
    expect(masterpieceEntry.status).toBe('modified')
    expect(masterpieceEntry.mutedChanged).toBe(true)
    expect(masterpieceEntry.mutedA).toBe(false)
    expect(masterpieceEntry.mutedB).toBe(true)

    const sceneDiff = report.zoneDiffs.find((z) => z.zoneId === 'scene_lighting')!
    const lightingEntry = sceneDiff.tokens.find((t) => t.label === 'cinematic_lighting')!
    expect(lightingEntry.weightChanged).toBe(true)
    expect(lightingEntry.weightA).toBe(1.1)
    expect(lightingEntry.weightB).toBe(1.25)
    expect(lightingEntry.weightDelta).toBe(0.15)

    const dynEntry = sceneDiff.tokens.find((t) => t.kind === 'dynamic')!
    expect(dynEntry.status).toBe('modified')
    expect(dynEntry.detailChanges.some((d) => d.includes('sunset'))).toBe(true)
    expect(dynEntry.detailChanges.some((d) => d.includes('night'))).toBe(true)

    const negDiff = report.zoneDiffs.find((z) => z.zoneId === 'negative')!
    expect(negDiff.trackMutedChanged).toBe(true)
    expect(report.compiled.negativeChanged).toBe(true)
  })

  it('detects zoneOrder changes, SyntaxOptions changes, and ComfyGenParams deltas', () => {
    const snapA = makeBaseSnapshot('snap_a', 'Before')
    const snapB = makeBaseSnapshot('snap_b', 'After')

    // Swap first two zones in zoneOrder
    snapB.doc.zoneOrder = [
      'subject',
      'quality',
      'artist_style',
      'character',
      'appearance',
      'action_expression',
      'scene_lighting',
      'negative',
    ]

    snapB.syntaxOptions.formatMode = 'underscore'
    snapB.syntaxOptions.enableLora = false

    snapB.params.width = 1024
    snapB.params.height = 1024
    snapB.params.steps = 32
    snapB.params.cfg = 6.5
    snapB.params.sampler = 'dpmpp_2m_sde'
    snapB.params.scheduler = 'karras'
    snapB.params.notes = '厚涂测试'

    const report = diffSnapshots(snapA, snapB, ILLUSTRIOUS_COMFYUI_PROFILE)

    expect(report.zoneOrderDiff.changed).toBe(true)
    expect(report.zoneOrderDiff.movedZones).toHaveLength(2)

    expect(report.summary.syntaxChanges).toBe(2)
    const fmtDiff = report.syntaxDiffs.find((s) => s.key === 'formatMode')!
    expect(fmtDiff.changed).toBe(true)
    expect(fmtDiff.valueA).toBe('space')
    expect(fmtDiff.valueB).toBe('underscore')

    expect(report.summary.paramChanges).toBe(7)
    const stepsDiff = report.paramDiffs.find((p) => p.key === 'steps')!
    expect(stepsDiff.changed).toBe(true)
    expect(stepsDiff.numericDelta).toBe(4)

    const cfgDiff = report.paramDiffs.find((p) => p.key === 'cfg')!
    expect(cfgDiff.changed).toBe(true)
    expect(cfgDiff.numericDelta).toBe(1)

    const samplerDiff = report.paramDiffs.find((p) => p.key === 'sampler')!
    expect(samplerDiff.changed).toBe(true)
    expect(samplerDiff.valueA).toBe('euler_ancestral')
    expect(samplerDiff.valueB).toBe('dpmpp_2m_sde')
  })
})
