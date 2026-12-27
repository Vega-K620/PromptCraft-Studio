import { describe, expect, it } from 'vitest'
import {
  estimateClipTokens,
  lintPromptDocument,
  lintRawComfySyntax,
} from '../src/core/linter'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
} from '../src/core/types'

describe('CLIP 75-Token estimator', () => {
  it('handles empty prompts cleanly', () => {
    const est = estimateClipTokens('   ')
    expect(est.estimatedTokens).toBe(0)
    expect(est.chunkCount).toBe(0)
    expect(est.remainingInCurrentChunk).toBe(75)
    expect(est.chunks).toEqual([])
  })

  it('strips ComfyUI weights and LoRA blocks while counting literal escaped parens', () => {
    const bare = estimateClipTokens('masterpiece, rem \\(re:zero\\), blue eyes')
    const weightedWithLora = estimateClipTokens(
      '(masterpiece:1.2), (rem \\(re:zero\\):1.15), blue eyes, <lora:style_v1:0.8>',
    )

    expect(bare.estimatedTokens).toBeGreaterThan(0)
    expect(weightedWithLora.estimatedTokens).toBe(bare.estimatedTokens + 1) // +1 for trailing comma before stripped LoRA
    expect(bare.chunkCount).toBe(1)
  })

  it('estimates dynamic blocks using their worst-case (longest) branch', () => {
    const dyn = estimateClipTokens('{red|extremely detailed shimmering golden sunset sky}')
    const longOnly = estimateClipTokens('extremely detailed shimmering golden sunset sky')
    expect(dyn.estimatedTokens).toBe(longOnly.estimatedTokens)
  })

  it('pads chunks across BREAK boundaries and tracks multi-chunk overflow', () => {
    const withBreak = estimateClipTokens('masterpiece, best quality, BREAK, 1girl, solo')
    expect(withBreak.chunkCount).toBe(2)
    expect(withBreak.chunks[0]?.tokensUsed).toBe(75)
    expect(withBreak.chunks[1]?.tokensUsed).toBeGreaterThan(0)

    // Exceed 75 tokens without BREAK
    const longTags = Array.from({ length: 60 }, (_, i) => `detailed_tag_${i}`).join(', ')
    const longEst = estimateClipTokens(longTags)
    expect(longEst.estimatedTokens).toBeGreaterThan(75)
    expect(longEst.chunkCount).toBeGreaterThanOrEqual(2)
  })
})

describe('Raw ComfyUI syntax linter', () => {
  it('flags unclosed/unmatched parens, braces, empty dynamic blocks, invalid weights, and malformed LoRAs', () => {
    const issues = lintRawComfySyntax(
      '(unclosed_tag:1.2, (bad_zero:0), (bad_num:1.2.3), (empty_w:), {unclosed, {}, <lora:broken>, <lora:no_close:0.8',
    )
    const codes = issues.map((i) => i.code)

    expect(codes).toContain('unclosed_paren')
    expect(codes).toContain('invalid_weight')
    expect(codes).toContain('unclosed_brace')
    expect(codes).toContain('empty_dynamic_block')
    expect(codes).toContain('malformed_lora')

    const unmatchedIssues = lintRawComfySyntax('masterpiece), stray_brace}')
    const unmatchedCodes = unmatchedIssues.map((i) => i.code)
    expect(unmatchedCodes).toContain('unmatched_closing_paren')
    expect(unmatchedCodes).toContain('unmatched_closing_brace')
  })

  it('passes valid ComfyUI syntax including escaped parens and kaomoji colons', () => {
    const valid =
      'masterpiece, (best quality:1.15), (rem \\(re:zero\\):1.2), {red hair|blue hair}, BREAK, <lora:anime_v2:0.75>, (:d:1.1)'
    expect(lintRawComfySyntax(valid)).toEqual([])
  })
})

describe('PromptDocument static linter', () => {
  it('detects cross-zone duplicates and positive/negative polarity conflicts while respecting mute', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.quality.items.push({
      id: 'q1',
      kind: 'tag',
      raw: 'best_quality',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.artist_style.items.push({
      id: 'a1',
      kind: 'tag',
      raw: 'Best Quality', // Normalized duplicate across zones!
      weight: 1.1,
      muted: false,
    })
    doc.tracks.appearance.items.push({
      id: 'ap1',
      kind: 'tag',
      raw: 'long_hair',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.negative.items.push({
      id: 'n1',
      kind: 'tag',
      raw: 'long hair', // Positive/Negative polarity conflict!
      weight: 1.0,
      muted: false,
    })

    const report = lintPromptDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    expect(report.issues.some((i) => i.code === 'duplicate_tag' && i.subject === 'best_quality')).toBe(true)
    expect(report.issues.some((i) => i.code === 'polarity_conflict' && i.subject === 'long_hair')).toBe(true)
    expect(report.warningCount).toBe(2)
    expect(report.errorCount).toBe(0)

    // Muting the duplicate & negative conflict silences both warnings
    doc.tracks.artist_style.items[0]!.muted = true
    doc.tracks.negative.items[0]!.muted = true
    const cleanReport = lintPromptDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    expect(cleanReport.warningCount).toBe(0)
  })

  it('validates structured token weights, empty dynamic blocks, malformed LoRAs, and kaomoji safety', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.action_expression.items.push(
      { id: 'k1', kind: 'tag', raw: ':)', weight: 1.0, muted: false }, // kaomoji with paren: no false positive!
      { id: 'bad_w', kind: 'tag', raw: 'smile', weight: 0, muted: false },
      { id: 'bad_p', kind: 'tag', raw: 'rem_(re:zero', weight: 1.0, muted: false },
      {
        id: 'empty_dyn',
        kind: 'dynamic',
        weight: 1.0,
        muted: false,
        options: [{ id: 'o1', raw: 'red_hair', muted: true }],
      },
      { id: 'bad_lora', kind: 'lora', name: '   ', weight: 0.8, muted: false },
    )

    const report = lintPromptDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    const codes = report.issues.map((i) => i.code)

    expect(codes).toContain('invalid_weight')
    expect(codes).toContain('unclosed_paren')
    expect(codes).toContain('empty_dynamic_block')
    expect(codes).toContain('malformed_lora')
    // Ensure `:)` did NOT produce an unmatched_closing_paren error
    expect(codes).not.toContain('unmatched_closing_paren')
  })

  it('emits an informational CLIP boundary notice when crossing 75 tokens', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    for (let i = 0; i < 45; i += 1) {
      doc.tracks.appearance.items.push({
        id: `t_${i}`,
        kind: 'tag',
        raw: `intricate_ornament_detail_${i}`,
        weight: 1.0,
        muted: false,
      })
    }

    const report = lintPromptDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    expect(report.positiveTokens.chunkCount).toBeGreaterThan(1)
    expect(report.issues.some((i) => i.code === 'clip_chunk_boundary' && i.severity === 'info')).toBe(
      true,
    )
  })
})
