import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  COMFY_SAMPLER_NAMES,
  COMFY_SCHEDULER_NAMES,
  type ComfyParamsKnowledgeBase,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useParamsStore } from '@/stores/params'

const kbPath = path.resolve(process.cwd(), 'public/data/comfy-params.json')
const kb = JSON.parse(fs.readFileSync(kbPath, 'utf8')) as ComfyParamsKnowledgeBase

describe('public/data/comfy-params.json integrity', () => {
  it('validates Illustrious 1MP pixel budget and 64px-aligned aspect presets', () => {
    expect(kb.profileId).toBe('illustrious-comfyui')
    expect(kb.pixelBudget.targetPixels).toBe(1_048_576)
    expect(kb.pixelBudget.pixelStep).toBe(64)

    const seenIds = new Set<string>()
    const ratioLabels = new Set<string>()
    let standardCount = 0
    let highresCount = 0

    for (const preset of kb.aspectPresets) {
      expect(seenIds.has(preset.id)).toBe(false)
      seenIds.add(preset.id)
      expect(preset.width % 64).toBe(0)
      expect(preset.height % 64).toBe(0)
      expect(preset.framingNote.trim().length).toBeGreaterThan(0)
      ratioLabels.add(preset.ratioLabel)
      if (preset.tier === 'standard_1mp') standardCount += 1
      if (preset.tier === 'highres_ref') highresCount += 1
    }

    expect(standardCount).toBeGreaterThanOrEqual(7)
    expect(highresCount).toBeGreaterThanOrEqual(3)
    for (const requiredRatio of ['1:1', '2:3', '3:4', '4:5', '9:16', '3:2', '16:9']) {
      expect(ratioLabels.has(requiredRatio)).toBe(true)
    }
  })

  it('validates all 46 ComfyUI samplers, 9 schedulers, direction guides, and style presets', () => {
    const samplerNames = kb.samplers.map((s) => s.name)
    expect(samplerNames).toEqual([...COMFY_SAMPLER_NAMES])
    expect(new Set(samplerNames).size).toBe(46)
    for (const s of kb.samplers) {
      expect(s.label.trim().length).toBeGreaterThan(0)
      expect(s.summary.trim().length).toBeGreaterThan(0)
    }

    const schedulerNames = kb.schedulers.map((s) => s.name)
    expect(schedulerNames).toEqual([...COMFY_SCHEDULER_NAMES])
    expect(new Set(schedulerNames).size).toBe(9)
    for (const sc of kb.schedulers) {
      expect(sc.label.trim().length).toBeGreaterThan(0)
      expect(sc.summary.trim().length).toBeGreaterThan(0)
    }

    const samplerSet = new Set(samplerNames)
    const schedulerSet = new Set(schedulerNames)

    expect(kb.directionGuides).toBeDefined()
    for (const key of ['resolution', 'steps', 'cfg', 'denoise', 'sNoise'] as const) {
      const guide = kb.directionGuides?.[key]
      expect(guide?.lowLabel.trim().length).toBeGreaterThan(0)
      expect(guide?.lowStyle.trim().length).toBeGreaterThan(0)
      expect(guide?.highLabel.trim().length).toBeGreaterThan(0)
      expect(guide?.highStyle.trim().length).toBeGreaterThan(0)
    }

    for (const group of [
      kb.resolutionBands,
      kb.stepsRanges,
      kb.cfgRanges,
      kb.denoiseRanges,
      kb.sNoiseRanges,
    ]) {
      expect(group.length).toBeGreaterThanOrEqual(4)
      for (const item of group) {
        expect(item.min).toBeLessThanOrEqual(item.max)
        expect(item.label.trim().length).toBeGreaterThan(0)
        expect(item.summary.trim().length).toBeGreaterThan(0)
        expect(item.traits.length).toBeGreaterThanOrEqual(2)
      }
    }

    expect(kb.stylePresets.length).toBeGreaterThanOrEqual(5)
    const presetIds = new Set<string>()
    for (const preset of kb.stylePresets) {
      expect(presetIds.has(preset.id)).toBe(false)
      presetIds.add(preset.id)
      expect(preset.params.width % 64).toBe(0)
      expect(preset.params.height % 64).toBe(0)
      expect(samplerSet.has(preset.params.sampler)).toBe(true)
      expect(schedulerSet.has(preset.params.scheduler)).toBe(true)
      expect(preset.objectiveProfile.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('Pinia useParamsStore & lossless view switching', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('manages resolution stepping, swapping, presets, custom ratios, and reactive summaries', () => {
    const paramsStore = useParamsStore()
    paramsStore.setKnowledgeBase(kb)

    expect(paramsStore.loaded).toBe(true)
    expect(paramsStore.params.width).toBe(832)
    expect(paramsStore.params.height).toBe(1216)
    expect(paramsStore.impactReport?.cards).toHaveLength(7)

    // Step width +64px and swap orientation
    paramsStore.stepResolution('width', 1)
    expect(paramsStore.params.width).toBe(896)

    paramsStore.swapDimensions()
    expect(paramsStore.params.width).toBe(1216)
    expect(paramsStore.params.height).toBe(896)
    expect(paramsStore.resolutionMetrics.orientation).toBe('landscape')

    // Apply aspect preset
    expect(paramsStore.applyAspectPreset('16_9')).toBe(true)
    expect(paramsStore.params.width).toBe(1344)
    expect(paramsStore.params.height).toBe(768)

    // Custom ratio 16:10
    const customMetrics = paramsStore.applyCustomRatio(16, 10)
    expect(customMetrics.isStepAligned).toBe(true)
    expect(paramsStore.params.width).toBe(customMetrics.width)
    expect(paramsStore.params.height).toBe(customMetrics.height)

    // Apply style preset and verify reactive matching & summary update
    expect(paramsStore.applyStylePresetById('seed_lock_ab')).toBe(true)
    expect(paramsStore.matchedPreset?.id).toBe('seed_lock_ab')
    expect(paramsStore.params.sampler).toBe('dpmpp_2m')
    expect(paramsStore.params.scheduler).toBe('sgm_uniform')
    expect(paramsStore.summaryText).toContain('dpmpp_2m')
    expect(paramsStore.summaryJson).toContain('"scheduler": "sgm_uniform"')
    expect(paramsStore.summaryCompact).toContain('dpmpp_2m / sgm_uniform')

    // Manual divergence clears matchedPreset
    paramsStore.updateParam('cfg', 6.5)
    expect(paramsStore.params.cfg).toBe(6.5)
    expect(paramsStore.matchedPreset).toBeUndefined()

    // Reset restores defaults
    paramsStore.resetToDefaults()
    expect(paramsStore.params.width).toBe(832)
    expect(paramsStore.params.height).toBe(1216)
    expect(paramsStore.params.sampler).toBe('euler_ancestral')
  })

  it('preserves prompt editor state and params state losslessly across view switches', () => {
    const app = useAppStore()
    const editor = useEditorStore()
    const paramsStore = useParamsStore()
    paramsStore.setKnowledgeBase(kb)

    expect(app.activeView).toBe('prompt')
    editor.addTagToken('quality', { raw: 'masterpiece' })
    editor.addTagToken('appearance', { raw: 'silver_hair', weight: 1.15 })

    app.setActiveView('params')
    expect(app.activeView).toBe('params')
    paramsStore.applyStylePresetById('hires_stage2_ref')

    app.setActiveView('prompt')
    expect(app.activeView).toBe('prompt')
    expect(editor.documentStats.activeTokens).toBe(2)
    expect(editor.serializedOutput.positive).toContain('masterpiece')
    expect(editor.serializedOutput.positive).toContain('(silver hair:1.15)')
    expect(paramsStore.params.denoise).toBe(0.42)
    expect(paramsStore.params.width).toBe(1216)
  })
})
