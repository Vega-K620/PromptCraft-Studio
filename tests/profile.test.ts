import { describe, expect, it } from 'vitest'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  ILLUSTRIOUS_ZONE_IDS,
  createEmptyPromptDocument,
  getBuiltinPromptProfile,
  getZonePolarity,
  listBuiltinPromptProfiles,
  type PromptProfile,
} from '../src/core/types'

describe('PromptProfile & illustrious-comfyui contract', () => {
  it('registers illustrious-comfyui with 8 standard zones in recommended order', () => {
    const profile = getBuiltinPromptProfile('illustrious-comfyui')
    expect(profile).toBeDefined()
    expect(profile?.id).toBe('illustrious-comfyui')
    expect(listBuiltinPromptProfiles().length).toBeGreaterThanOrEqual(1)

    expect(ILLUSTRIOUS_COMFYUI_PROFILE.zones.map((z) => z.id)).toEqual([
      'quality',
      'subject',
      'artist_style',
      'character',
      'appearance',
      'action_expression',
      'scene_lighting',
      'negative',
    ])
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.defaultZoneOrder).toEqual(ILLUSTRIOUS_ZONE_IDS)

    const positiveZones = ILLUSTRIOUS_COMFYUI_PROFILE.zones.filter(
      (z) => z.polarity === 'positive',
    )
    const negativeZones = ILLUSTRIOUS_COMFYUI_PROFILE.zones.filter(
      (z) => z.polarity === 'negative',
    )
    expect(positiveZones).toHaveLength(7)
    expect(negativeZones).toHaveLength(1)
    expect(negativeZones[0]?.id).toBe('negative')
  })

  it('defines Illustrious ~1MP pixel budget and ComfyUI defaults', () => {
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.defaultSyntaxOptions.formatMode).toBe('space')
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.defaultSyntaxOptions.escapeParentheses).toBe(true)
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.targetPixelBudget).toBe(1_048_576)
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.pixelStep).toBe(64)
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.clipChunkSize).toBe(75)
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams.width % 64).toBe(0)
    expect(ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams.height % 64).toBe(0)
  })

  it('creates an empty PromptDocument aligned to any extensible PromptProfile', () => {
    type FluxZoneId = 'main_caption' | 'style_notes'
    const customFluxProfile: PromptProfile<FluxZoneId> = {
      id: 'flux-natural-demo',
      name: 'Flux Natural',
      description: 'Extensible profile smoke test',
      modelFamily: 'flux',
      syntaxDialect: 'natural-language',
      defaultSyntaxOptions: {
        ...ILLUSTRIOUS_COMFYUI_PROFILE.defaultSyntaxOptions,
        enableBreak: false,
      },
      zones: [
        {
          id: 'main_caption',
          label: '主描述',
          labelEn: 'Caption',
          description: 'Main scene description',
          polarity: 'positive',
          defaultOrder: 0,
          accentToken: 'sky',
        },
        {
          id: 'style_notes',
          label: '风格补充',
          labelEn: 'Style',
          description: 'Style cues',
          polarity: 'positive',
          defaultOrder: 1,
          accentToken: 'violet',
        },
      ],
      defaultZoneOrder: ['main_caption', 'style_notes'],
      paramSpec: ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec,
    }

    const doc = createEmptyPromptDocument(customFluxProfile)
    expect(doc.profileId).toBe('flux-natural-demo')
    expect(doc.zoneOrder).toEqual(['main_caption', 'style_notes'])
    expect(doc.tracks.main_caption.items).toEqual([])
    expect(doc.tracks.style_notes.muted).toBe(false)
    expect(getZonePolarity(customFluxProfile, 'main_caption')).toBe('positive')
  })
})
