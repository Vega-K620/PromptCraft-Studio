import { describe, expect, it } from 'vitest'
import {
  formatTagText,
  formatWeight,
  isUnderscoreProtectedTag,
  normalizeTagKey,
  parseComfyPrompt,
  serializeDocument,
  serializeToken,
  serializeTokens,
  serializeZone,
} from '../src/core/syntax'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  type PromptTokenItem,
} from '../src/core/types'

describe('ComfyUI syntax normalization & kaomoji protection', () => {
  it('normalizes case, spaces, underscores, and escaped parentheses identically', () => {
    expect(normalizeTagKey('long_hair')).toBe('long_hair')
    expect(normalizeTagKey('Long  Hair')).toBe('long_hair')
    expect(normalizeTagKey('rem_(re:zero)')).toBe('rem_(re:zero)')
    expect(normalizeTagKey('rem (re:zero)')).toBe('rem_(re:zero)')
    expect(normalizeTagKey('rem_\\(re:zero\\)')).toBe('rem_(re:zero)')
    expect(normalizeTagKey('rem \\(re:zero\\)')).toBe('rem_(re:zero)')
  })

  it('protects kaomoji and special symbols from underscore replacement', () => {
    const kaomojis = [
      '>_<',
      '^_^',
      'o_o',
      '@_@',
      'x_x',
      '=_=',
      't_t',
      'u_u',
      'v_v',
      "+_+'",
      '0_0',
      '>_>',
      '<_<',
      ';_;',
      ':d',
      ';d',
    ]

    for (const k of kaomojis) {
      expect(isUnderscoreProtectedTag(k)).toBe(true)
      expect(
        formatTagText(k, { formatMode: 'space', escapeParentheses: true }),
      ).toBe(k)
      expect(
        formatTagText(k, { formatMode: 'underscore', escapeParentheses: true }),
      ).toBe(k)
    }

    // Custom whitelist extension
    expect(
      formatTagText('custom_sym', {
        formatMode: 'space',
        escapeParentheses: true,
        preserveUnderscoreWhitelist: ['custom_sym'],
      }),
    ).toBe('custom_sym')
  })

  it('escapes parentheses inside tags without double-escaping', () => {
    expect(
      formatTagText('rem_(re:zero)', {
        formatMode: 'space',
        escapeParentheses: true,
      }),
    ).toBe('rem \\(re:zero\\)')

    expect(
      formatTagText('rem_(re:zero)', {
        formatMode: 'underscore',
        escapeParentheses: true,
      }),
    ).toBe('rem_\\(re:zero\\)')

    // Already escaped input must not double-escape
    expect(
      formatTagText('fate_\\(series\\)', {
        formatMode: 'underscore',
        escapeParentheses: true,
      }),
    ).toBe('fate_\\(series\\)')

    // Escape disabled
    expect(
      formatTagText('rem_(re:zero)', {
        formatMode: 'space',
        escapeParentheses: false,
      }),
    ).toBe('rem (re:zero)')
  })

  it('formats weights cleanly without trailing zeros', () => {
    expect(formatWeight(1.0)).toBe('1')
    expect(formatWeight(1.15)).toBe('1.15')
    expect(formatWeight(1.2)).toBe('1.2')
    expect(formatWeight(0.80000001)).toBe('0.8')
    expect(formatWeight(1.254)).toBe('1.25')
  })
})

describe('ComfyUI serializer', () => {
  it('serializes tags, weights, muted tokens, BREAK, and LoRA blocks', () => {
    const tokens: PromptTokenItem[] = [
      { id: '1', kind: 'tag', raw: 'masterpiece', weight: 1.0, muted: false },
      { id: '2', kind: 'tag', raw: 'best_quality', weight: 1.15, muted: false },
      { id: '3', kind: 'tag', raw: 'rem_(re:zero)', weight: 1.2, muted: false },
      { id: '4', kind: 'tag', raw: 'muted_tag', weight: 1.3, muted: true },
      { id: '5', kind: 'break', muted: false },
      { id: '6', kind: 'lora', name: 'illustrious_style_v2', weight: 0.75, muted: false },
      { id: '7', kind: 'tag', raw: '>_<', weight: 1.0, muted: false },
    ]

    expect(serializeTokens(tokens, { formatMode: 'space' })).toBe(
      'masterpiece, (best quality:1.15), (rem \\(re:zero\\):1.2), BREAK, <lora:illustrious_style_v2:0.75>, >_<',
    )

    expect(
      serializeTokens(tokens, {
        formatMode: 'underscore',
        enableBreak: false,
        enableLora: false,
      }),
    ).toBe('masterpiece, (best_quality:1.15), (rem_\\(re:zero\\):1.2), >_<')
  })

  it('serializes dynamic choice blocks with branch muting, single-option option, and weights', () => {
    const dynamicToken: PromptTokenItem = {
      id: 'd1',
      kind: 'dynamic',
      weight: 1.1,
      muted: false,
      options: [
        { id: 'o1', raw: 'red_hair', muted: false },
        { id: 'o2', raw: 'blue_hair', muted: true },
        { id: 'o3', raw: 'silver_hair', muted: false },
      ],
    }

    expect(serializeToken(dynamicToken, { formatMode: 'space' })).toBe(
      '({red hair|silver hair}:1.1)',
    )

    // Only 1 active option remaining
    const singleActive: PromptTokenItem = {
      id: 'd2',
      kind: 'dynamic',
      weight: 1.0,
      muted: false,
      options: [
        { id: 'o1', raw: 'red_hair', muted: false },
        { id: 'o2', raw: 'blue_hair', muted: true },
      ],
    }

    expect(
      serializeToken(singleActive, {
        formatMode: 'space',
        simplifySingleDynamicOption: false,
      }),
    ).toBe('{red hair}')
    expect(
      serializeToken(singleActive, {
        formatMode: 'space',
        simplifySingleDynamicOption: true,
      }),
    ).toBe('red hair')

    // All branches muted -> omitted
    const allMuted: PromptTokenItem = {
      id: 'd3',
      kind: 'dynamic',
      weight: 1.0,
      muted: false,
      options: [{ id: 'o1', raw: 'red_hair', muted: true }],
    }
    expect(serializeToken(allMuted)).toBeNull()
  })

  it('outputs full positive/negative prompts and per-zone outputs respecting zoneOrder and track mute', () => {
    const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    doc.tracks.quality.items.push({
      id: 'q1',
      kind: 'tag',
      raw: 'masterpiece',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.subject.items.push({
      id: 's1',
      kind: 'tag',
      raw: '1girl',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.character.items.push({
      id: 'c1',
      kind: 'tag',
      raw: 'rem_(re:zero)',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.negative.items.push({
      id: 'n1',
      kind: 'tag',
      raw: 'lowres',
      weight: 1.2,
      muted: false,
    })

    // Reorder subject ahead of quality
    doc.zoneOrder = [
      'subject',
      'quality',
      'artist_style',
      'character',
      'appearance',
      'action_expression',
      'scene_lighting',
      'negative',
    ]

    const out = serializeDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    expect(out.positive).toBe('1girl, masterpiece, rem \\(re:zero\\)')
    expect(out.negative).toBe('(lowres:1.2)')
    expect(out.zones.character).toBe('rem \\(re:zero\\)')
    expect(serializeZone(doc, 'subject')).toBe('1girl')

    // Mute entire character track
    doc.tracks.character.muted = true
    const mutedOut = serializeDocument(doc, ILLUSTRIOUS_COMFYUI_PROFILE)
    expect(mutedOut.zones.character).toBe('')
    expect(mutedOut.positive).toBe('1girl, masterpiece')
  })
})

describe('ComfyUI bidirectional parser', () => {
  it('distinguishes escaped tag parentheses from weight parentheses and nested shorthand', () => {
    const input =
      'masterpiece, (best quality:1.15), (solo), ((1girl)), (((highres))), rem_\\(re:zero\\), (rem \\(re:zero\\):1.2), (fate \\(series\\)), ((tag:1.2))'

    const { tokens } = parseComfyPrompt(input)
    expect(tokens).toHaveLength(9)

    expect(tokens[0]).toMatchObject({ kind: 'tag', raw: 'masterpiece', weight: 1 })
    expect(tokens[1]).toMatchObject({ kind: 'tag', raw: 'best quality', weight: 1.15 })
    expect(tokens[2]).toMatchObject({ kind: 'tag', raw: 'solo', weight: 1.1 })
    expect(tokens[3]).toMatchObject({ kind: 'tag', raw: '1girl', weight: 1.21 })
    expect(tokens[4]).toMatchObject({ kind: 'tag', raw: 'highres', weight: 1.331 })
    expect(tokens[5]).toMatchObject({ kind: 'tag', raw: 'rem_(re:zero)', weight: 1 })
    expect(tokens[6]).toMatchObject({ kind: 'tag', raw: 'rem (re:zero)', weight: 1.2 })
    expect(tokens[7]).toMatchObject({ kind: 'tag', raw: 'fate (series)', weight: 1.1 })
    expect(tokens[8]).toMatchObject({ kind: 'tag', raw: 'tag', weight: 1.32 })
  })

  it('handles unescaped Danbooru tag parentheses and weighted multi-tag groups', () => {
    const input =
      'rem_(re:zero), (rem_(re:zero):1.25), (masterpiece, best quality:1.15), (:d:1.2), (:d)'

    const { tokens } = parseComfyPrompt(input)
    expect(tokens).toHaveLength(6)
    expect(tokens[0]).toMatchObject({ kind: 'tag', raw: 'rem_(re:zero)', weight: 1 })
    expect(tokens[1]).toMatchObject({ kind: 'tag', raw: 'rem_(re:zero)', weight: 1.25 })
    expect(tokens[2]).toMatchObject({ kind: 'tag', raw: 'masterpiece', weight: 1.15 })
    expect(tokens[3]).toMatchObject({ kind: 'tag', raw: 'best quality', weight: 1.15 })
    expect(tokens[4]).toMatchObject({ kind: 'tag', raw: ':d', weight: 1.2 })
    expect(tokens[5]).toMatchObject({ kind: 'tag', raw: ':d', weight: 1.1 })
  })

  it('parses dynamic choices, BREAK (comma or whitespace separated), and LoRA blocks', () => {
    const input =
      '1girl <lora:my_style_v1:0.8>, ({red hair|blue hair|rem \\(re:zero\\)}:1.15)\nBREAK\nblue sky, <lora:detailer:0.6:0.4>'

    const { tokens } = parseComfyPrompt(input)
    expect(tokens).toHaveLength(6)

    expect(tokens[0]).toMatchObject({ kind: 'tag', raw: '1girl', weight: 1 })
    expect(tokens[1]).toMatchObject({
      kind: 'lora',
      name: 'my_style_v1',
      weight: 0.8,
    })
    expect(tokens[2]).toMatchObject({
      kind: 'dynamic',
      weight: 1.15,
    })
    if (tokens[2]?.kind === 'dynamic') {
      expect(tokens[2].options.map((o) => o.raw)).toEqual([
        'red hair',
        'blue hair',
        'rem (re:zero)',
      ])
    }
    expect(tokens[3]).toMatchObject({ kind: 'break' })
    expect(tokens[4]).toMatchObject({ kind: 'tag', raw: 'blue sky', weight: 1 })
    expect(tokens[5]).toMatchObject({
      kind: 'lora',
      name: 'detailer',
      weight: 0.6,
    })
  })

  it('round-trips serialized ComfyUI prompts deterministically', () => {
    const original =
      'masterpiece, (best quality:1.15), (rem \\(re:zero\\):1.2), {short hair|long hair}, BREAK, <lora:anime_v3:0.75>, >_<'
    const { tokens } = parseComfyPrompt(original)
    const reserialized = serializeTokens(tokens, { formatMode: 'space' })
    expect(reserialized).toBe(original)
  })
})
