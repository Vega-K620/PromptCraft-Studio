import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  COMFY_SAMPLER_NAMES,
  COMFY_SCHEDULER_NAMES,
  DEFAULT_PIXEL_BUDGET,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  alignToStep,
  analyzeResolution,
  applyStylePreset,
  calculateBucketForRatio,
  detectMatchingStylePreset,
  evaluateParamImpacts,
  formatComfyParamsSummary,
  formatExactRatio,
  formatFriendlyRatio,
  normalizeComfyGenParams,
  swapResolution,
  type ComfyGenParams,
  type ComfyParamsKnowledgeBase,
} from '@/core'

const kbPath = path.resolve(process.cwd(), 'public/data/comfy-params.json')
const kb = JSON.parse(fs.readFileSync(kbPath, 'utf8')) as ComfyParamsKnowledgeBase

describe('core/params resolution & 1MP pixel bucket engine', () => {
  it('snaps dimensions to 64px grid and clamps within valid bounds', () => {
    expect(alignToStep(1000)).toBe(1024)
    expect(alignToStep(830)).toBe(832)
    expect(alignToStep(200)).toBe(512)
    expect(alignToStep(4096)).toBe(2048)
    expect(alignToStep(Number.NaN)).toBe(512)
  })

  it('analyzes Illustrious 1MP buckets and detects non-64px alignment objectively', () => {
    const square = analyzeResolution(1024, 1024)
    expect(square.totalPixels).toBe(1_048_576)
    expect(square.megapixels).toBe(1.05)
    expect(square.deviationPercent).toBe(0)
    expect(square.isStepAligned).toBe(true)
    expect(square.orientation).toBe('square')
    expect(square.exactRatio).toBe('1:1')
    expect(square.friendlyRatio).toBe('1:1')
    expect(square.tier).toBe('optimal_1mp')

    const portrait = analyzeResolution(832, 1216)
    expect(portrait.totalPixels).toBe(1_011_712)
    expect(portrait.deviationPercent).toBe(-3.5)
    expect(portrait.orientation).toBe('portrait')
    expect(portrait.friendlyRatio).toBe('≈2:3')
    expect(portrait.isStepAligned).toBe(true)
    expect(portrait.tier).toBe('optimal_1mp')

    const unaligned = analyzeResolution(800, 1200)
    expect(unaligned.isStepAligned).toBe(false)
    expect(formatExactRatio(800, 1200)).toBe('2:3')
    expect(formatFriendlyRatio(800, 1200)).toBe('2:3')

    const highres = analyzeResolution(1216, 1856)
    expect(highres.tier).toBe('highres')
    expect(highres.pixelRatio).toBeGreaterThan(2.0)
  })

  it('calculates 64px-aligned ~1MP buckets for arbitrary aspect ratios', () => {
    const r11 = calculateBucketForRatio(1, 1)
    expect(r11.width).toBe(1024)
    expect(r11.height).toBe(1024)
    expect(r11.isStepAligned).toBe(true)

    const r169 = calculateBucketForRatio(16, 9)
    expect(r169.width).toBe(1344)
    expect(r169.height).toBe(768)
    expect(r169.isStepAligned).toBe(true)
    expect(r169.tier).toBe('optimal_1mp')

    const r1610 = calculateBucketForRatio(16, 10)
    expect(r1610.isStepAligned).toBe(true)
    expect(r1610.width % DEFAULT_PIXEL_BUDGET.pixelStep).toBe(0)
    expect(r1610.height % DEFAULT_PIXEL_BUDGET.pixelStep).toBe(0)
    expect(Math.abs(r1610.deviationPercent)).toBeLessThan(12)
    expect(r1610.orientation).toBe('landscape')

    const swapped = swapResolution(r169.width, r169.height)
    expect(swapped).toEqual({ width: 768, height: 1344 })
  })
})

describe('core/params impact evaluation, presets & formatter', () => {
  it('evaluates objective visual impacts for all 7 ComfyUI parameter dimensions', () => {
    const params: ComfyGenParams = {
      ...ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams,
    }
    const report = evaluateParamImpacts(params, kb)

    expect(report.cards).toHaveLength(7)
    expect(report.cards.map((c) => c.key)).toEqual([
      'resolution',
      'steps',
      'cfg',
      'sampler',
      'scheduler',
      'denoise',
      'sNoise',
    ])
    expect(report.activeSampler?.name).toBe('euler_ancestral')
    expect(report.activeScheduler?.name).toBe('normal')
    expect(report.objectiveTags.length).toBeGreaterThanOrEqual(3)

    // Numeric parameters carry explicit low-vs-high style direction guides
    for (const key of ['resolution', 'steps', 'cfg', 'denoise', 'sNoise'] as const) {
      const card = report.cards.find((c) => c.key === key)
      expect(card?.directionGuide?.lowLabel.trim().length).toBeGreaterThan(0)
      expect(card?.directionGuide?.lowStyle.trim().length).toBeGreaterThan(0)
      expect(card?.directionGuide?.highLabel.trim().length).toBeGreaterThan(0)
      expect(card?.directionGuide?.highStyle.trim().length).toBeGreaterThan(0)
    }
    expect(report.cards.find((c) => c.key === 'sampler')?.directionGuide).toBeUndefined()
    expect(report.cards.find((c) => c.key === 'scheduler')?.directionGuide).toBeUndefined()

    // Newly added ComfyUI samplers & schedulers resolve cleanly
    const modernReport = evaluateParamImpacts(
      { ...params, sampler: 'res_multistep_cfg_pp', scheduler: 'kl_optimal' },
      kb,
    )
    expect(modernReport.activeSampler?.name).toBe('res_multistep_cfg_pp')
    expect(modernReport.activeScheduler?.name).toBe('kl_optimal')
    expect(COMFY_SAMPLER_NAMES).toHaveLength(46)
    expect(COMFY_SCHEDULER_NAMES).toHaveLength(9)

    // Deterministic sampler appends objective s_noise note
    const detReport = evaluateParamImpacts(
      { ...params, sampler: 'dpmpp_2m', scheduler: 'sgm_uniform' },
      kb,
    )
    const sNoiseCard = detReport.cards.find((c) => c.key === 'sNoise')
    expect(
      sNoiseCard?.traits.some((t) => t.dimension === '当前采样器特性'),
    ).toBe(true)
  })

  it('applies and detects style presets while preserving optional user notes', () => {
    const base: ComfyGenParams = {
      ...ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams,
      notes: 'Illustrious XL v1.1 + standard VAE',
    }
    const painterly = kb.stylePresets.find((p) => p.id === 'painterly_impasto')!
    const applied = applyStylePreset(base, painterly)

    expect(applied.stylePresetId).toBe('painterly_impasto')
    expect(applied.sampler).toBe('dpmpp_2m_sde')
    expect(applied.scheduler).toBe('karras')
    expect(applied.notes).toBe('Illustrious XL v1.1 + standard VAE')
    expect(detectMatchingStylePreset(applied, kb.stylePresets)?.id).toBe(
      'painterly_impasto',
    )

    // Diverging from preset breaks exact preset match
    const modified = { ...applied, steps: applied.steps + 2 }
    expect(detectMatchingStylePreset(modified, kb.stylePresets)).toBeUndefined()
  })

  it('normalizes out-of-range ComfyGenParams safely', () => {
    const normalized = normalizeComfyGenParams({
      width: 100,
      height: 5000,
      steps: 999,
      cfg: 0.2,
      denoise: 1.8,
      sNoise: 0.1,
    })
    expect(normalized.width).toBe(512)
    expect(normalized.height).toBe(2048)
    expect(normalized.steps).toBe(100)
    expect(normalized.cfg).toBe(1)
    expect(normalized.denoise).toBe(1)
    expect(normalized.sNoise).toBe(0.5)
  })

  it('formats ComfyUI parameter summaries in text, comfy_json, and compact modes', () => {
    const params: ComfyGenParams = {
      width: 896,
      height: 1152,
      steps: 32,
      cfg: 6.0,
      sampler: 'dpmpp_2m_sde',
      scheduler: 'karras',
      denoise: 1.0,
      sNoise: 1.02,
      stylePresetId: 'painterly_impasto',
      notes: 'High-contrast lighting test',
    }

    const text = formatComfyParamsSummary(params, {
      format: 'text',
      presetName: '华丽厚涂 · 电影光影层次',
    })
    expect(text).toContain('896 x 1152')
    expect(text).toContain('sampler_name : dpmpp_2m_sde')
    expect(text).toContain('scheduler    : karras')
    expect(text).toContain('s_noise      : 1.02')
    expect(text).toContain('High-contrast lighting test')

    const jsonText = formatComfyParamsSummary(params, {
      format: 'comfy_json',
      presetName: '华丽厚涂 · 电影光影层次',
    })
    const parsed = JSON.parse(jsonText) as {
      profileId: string
      latent: { width: number; height: number; aligned64: boolean }
      ksampler: { steps: number; cfg: number; sampler_name: string; scheduler: string; denoise: number }
      noise: { s_noise: number }
      notes?: string
    }
    expect(parsed.profileId).toBe('illustrious-comfyui')
    expect(parsed.latent.width).toBe(896)
    expect(parsed.latent.height).toBe(1152)
    expect(parsed.latent.aligned64).toBe(true)
    expect(parsed.ksampler.sampler_name).toBe('dpmpp_2m_sde')
    expect(parsed.ksampler.scheduler).toBe('karras')
    expect(parsed.noise.s_noise).toBe(1.02)
    expect(parsed.notes).toBe('High-contrast lighting test')

    const compact = formatComfyParamsSummary(params, {
      format: 'compact',
      presetName: '华丽厚涂',
    })
    expect(compact).toContain('896x1152')
    expect(compact).toContain('Steps 32')
    expect(compact).toContain('CFG 6.0')
    expect(compact).toContain('dpmpp_2m_sde / karras')
    expect(compact).toContain('s_noise 1.02')
  })
})
