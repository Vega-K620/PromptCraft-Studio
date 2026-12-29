import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  ANIMA_COMFYUI_PROFILE,
  BUILTIN_PROMPT_PROFILES,
  FLUX_COMFYUI_PROFILE,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  NOOBAI_COMFYUI_PROFILE,
  NOVELAI_V4_PROFILE,
  PONY_COMFYUI_PROFILE,
  SD15_COMFYUI_PROFILE,
  createEmptyPromptDocument,
  getBuiltinPromptProfile,
  lintPromptDocument,
  migratePromptDocument,
  parseComfyPrompt,
  serializeDocument,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'
import { createWorkspaceStorage } from '@/utils/storage'

describe('Multi-Model PromptProfile registry, syntax dialects, and migration', () => {
  it('registers all 9 mainstream built-in model profiles including Anima', () => {
    const ids = BUILTIN_PROMPT_PROFILES.map((p) => p.id)
    expect(ids).toEqual([
      'illustrious-comfyui',
      'anima-comfyui',
      'noobai-comfyui',
      'pony-comfyui',
      'novelai-v4',
      'flux-comfyui',
      'sd35-qwen-comfyui',
      'sdxl-realistic',
      'sd15-comfyui',
    ])

    for (const profile of BUILTIN_PROMPT_PROFILES) {
      expect(getBuiltinPromptProfile(profile.id)).toBe(profile)
      expect(profile.zones).toHaveLength(8)
      expect(profile.starterTemplate.length).toBeGreaterThan(0)
      expect(profile.paramSpec.pixelStep).toBeGreaterThan(0)
      expect(profile.paramSpec.clipChunkSize).toBeGreaterThanOrEqual(75)
    }
  })

  it('compiles Anima hybrid syntax: preserves score_* underscores, @artist prefix, omits weights, and joins prose cleanly', () => {
    const doc = createEmptyPromptDocument(ANIMA_COMFYUI_PROFILE)
    doc.tracks.quality.items.push(
      { id: '1', kind: 'tag', raw: 'masterpiece', weight: 1.0, muted: false },
      { id: '2', kind: 'tag', raw: 'score_7', weight: 1.0, muted: false },
    )
    doc.tracks.artist_style.items.push({
      id: '3',
      kind: 'tag',
      raw: '@nnn_yryr',
      weight: 1.25,
      muted: false,
    })
    doc.tracks.appearance.items.push({
      id: '4',
      kind: 'tag',
      raw: 'long_silver_hair',
      weight: 1.3,
      muted: false,
    })
    doc.tracks.action_expression.items.push({
      id: '5',
      kind: 'tag',
      raw: 'She is smiling softly at a wooden cafe table.',
      weight: 1.0,
      muted: false,
    })
    doc.tracks.scene_lighting.items.push({
      id: '6',
      kind: 'tag',
      raw: 'Warm window light fills the room.',
      weight: 1.0,
      muted: false,
    })

    const out = serializeDocument(doc, ANIMA_COMFYUI_PROFILE)
    expect(out.positive).toBe(
      'masterpiece, score_7, @nnn yryr, long silver hair, She is smiling softly at a wooden cafe table. Warm window light fills the room.',
    )

    const report = lintPromptDocument(doc, ANIMA_COMFYUI_PROFILE)
    expect(report.positiveTokens.chunkSize).toBe(512)
    expect(report.positiveTokens.chunkCount).toBe(1)
  })

  it('preserves Pony score_* / source_* / rating_* underscores in space mode', () => {
    const doc = createEmptyPromptDocument(PONY_COMFYUI_PROFILE)
    doc.tracks.quality.items.push(
      { id: '1', kind: 'tag', raw: 'score_9', weight: 1.0, muted: false },
      { id: '2', kind: 'tag', raw: 'score_8_up', weight: 1.0, muted: false },
      { id: '3', kind: 'tag', raw: 'source_anime', weight: 1.0, muted: false },
      { id: '4', kind: 'tag', raw: 'rating_safe', weight: 1.0, muted: false },
    )
    doc.tracks.appearance.items.push({
      id: '5',
      kind: 'tag',
      raw: 'long_hair',
      weight: 1.15,
      muted: false,
    })

    const out = serializeDocument(doc, PONY_COMFYUI_PROFILE)
    expect(out.positive).toBe(
      'score_9, score_8_up, source_anime, rating_safe, (long hair:1.15)',
    )
  })

  it('supports NovelAI v4 numeric weight (w::tag::) round-trip and v3 brace weights ({}/[])', () => {
    const doc = createEmptyPromptDocument(NOVELAI_V4_PROFILE)
    doc.tracks.appearance.items.push(
      { id: '1', kind: 'tag', raw: 'long_hair', weight: 1.15, muted: false },
      { id: '2', kind: 'tag', raw: 'blurry', weight: 0.9, muted: false },
    )

    const v4Out = serializeDocument(doc, NOVELAI_V4_PROFILE)
    expect(v4Out.positive).toBe('1.15::long hair::, 0.9::blurry::')

    const parsed = parseComfyPrompt(v4Out.positive)
    expect(parsed.tokens).toHaveLength(2)
    expect(parsed.tokens[0]?.kind === 'tag' && parsed.tokens[0].weight).toBe(1.15)
    expect(parsed.tokens[1]?.kind === 'tag' && parsed.tokens[1].weight).toBe(0.9)

    const v3Out = serializeDocument(doc, NOVELAI_V4_PROFILE, {
      weightSyntax: 'nai-braces',
    })
    expect(v3Out.positive).toBe('{{{long hair}}}, [[blurry]]')
  })

  it('migrates prompts across models cleanly (quality prefixes, artist prefixes, and Flux cleanup)', () => {
    const src = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
    src.tracks.quality.items.push(
      { id: 'q1', kind: 'tag', raw: 'masterpiece', weight: 1.0, muted: false },
      { id: 'q2', kind: 'tag', raw: 'newest', weight: 1.0, muted: false },
    )
    src.tracks.artist_style.items.push({
      id: 'a1',
      kind: 'tag',
      raw: 'artist:wlop',
      weight: 1.0,
      muted: false,
    })
    src.tracks.appearance.items.push({
      id: 'p1',
      kind: 'tag',
      raw: 'long_hair',
      weight: 1.1,
      muted: false,
    })

    // Illustrious -> Anima
    const toAnima = migratePromptDocument(src, ILLUSTRIOUS_COMFYUI_PROFILE, ANIMA_COMFYUI_PROFILE)
    expect(toAnima.doc.tracks.artist_style.items[0]?.kind === 'tag' && toAnima.doc.tracks.artist_style.items[0].raw).toBe('@wlop')
    expect(toAnima.doc.tracks.quality.items.some((t) => t.kind === 'tag' && t.raw === 'score_7')).toBe(true)

    // Illustrious -> Pony
    const toPony = migratePromptDocument(src, ILLUSTRIOUS_COMFYUI_PROFILE, PONY_COMFYUI_PROFILE)
    expect(toPony.doc.tracks.quality.items.map((t) => (t.kind === 'tag' ? t.raw : ''))).toEqual([
      'score_9',
      'score_8_up',
      'score_7_up',
      'score_6_up',
    ])
    expect(toPony.doc.tracks.artist_style.items[0]?.kind === 'tag' && toPony.doc.tracks.artist_style.items[0].raw).toBe('wlop')

    // Pony -> Flux (strips score tags and collapses negative)
    const toFlux = migratePromptDocument(toPony.doc, PONY_COMFYUI_PROFILE, FLUX_COMFYUI_PROFILE)
    expect(toFlux.doc.tracks.quality.items).toHaveLength(0)
    expect(toFlux.doc.tracks.appearance.items).toHaveLength(1)
    expect(toFlux.doc.tracks.negative.collapsed).toBe(true)
  })
})

describe('Multi-Model workspace switching, per-profile drafts, and migration store flow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('persists independent drafts per model and supports seamless switching and migration', async () => {
    const storage = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })
    const app = useAppStore()
    const editor = useEditorStore()
    const params = useParamsStore()
    const workspace = useWorkspaceStore()

    await workspace.hydrateFromStorage(storage)
    expect(app.activeProfileId).toBe(ILLUSTRIOUS_COMFYUI_PROFILE.id)

    // Populate Illustrious workspace
    editor.addTagToken('quality', { raw: 'masterpiece' })
    editor.addTagToken('appearance', { raw: 'silver_hair' })
    params.setParams({ width: 832, height: 1216, steps: 32, cfg: 6.0 })

    // Switch to Anima -> fresh Anima defaults
    const swAnima = await workspace.switchProfile(ANIMA_COMFYUI_PROFILE.id)
    expect(swAnima.switched).toBe(true)
    expect(swAnima.restoredDraft).toBe(false)
    expect(editor.profile.id).toBe(ANIMA_COMFYUI_PROFILE.id)
    expect(editor.documentStats.totalTokens).toBe(0)
    expect(params.params.sampler).toBe('er_sde')
    expect(params.params.width).toBe(896)
    expect(params.pixelBudget.pixelStep).toBe(32)

    // Add artist tag in Anima -> auto @ prefix
    const artistTok = editor.addCatalogTag('artist_style', {
      raw: 'cutesexyrobutts',
      isArtistTag: true,
    })
    expect(artistTok?.raw).toBe('@cutesexyrobutts')

    // Switch back to Illustrious -> exact draft & params restored!
    const swBack = await workspace.switchProfile(ILLUSTRIOUS_COMFYUI_PROFILE.id)
    expect(swBack.switched).toBe(true)
    expect(swBack.restoredDraft).toBe(true)
    expect(editor.doc.tracks.appearance.items[0]?.kind === 'tag' && editor.doc.tracks.appearance.items[0].raw).toBe('silver_hair')
    expect(params.params.steps).toBe(32)

    // Switch back to Anima -> Anima draft restored!
    const swAnimaAgain = await workspace.switchProfile(ANIMA_COMFYUI_PROFILE.id)
    expect(swAnimaAgain.restoredDraft).toBe(true)
    expect(editor.doc.tracks.artist_style.items[0]?.kind === 'tag' && editor.doc.tracks.artist_style.items[0].raw).toBe('@cutesexyrobutts')

    // Migrate Anima -> NoobAI (@cutesexyrobutts -> artist:cutesexyrobutts)
    const mig = await workspace.migrateCurrentPromptToProfile(NOOBAI_COMFYUI_PROFILE.id)
    expect(mig.totalTokens).toBeGreaterThanOrEqual(1)
    expect(editor.profile.id).toBe(NOOBAI_COMFYUI_PROFILE.id)
    expect(editor.doc.tracks.artist_style.items[0]?.kind === 'tag' && editor.doc.tracks.artist_style.items[0].raw).toBe('artist:cutesexyrobutts')

    // Switch to SD 1.5 -> 512px pixel budget (~0.26MP)
    await workspace.switchProfile(SD15_COMFYUI_PROFILE.id)
    expect(params.pixelBudget.targetPixels).toBe(262_144)
    expect(params.params.width).toBe(512)
    expect(params.params.height).toBe(768)
  })
})
