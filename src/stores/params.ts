import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_PIXEL_BUDGET,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  alignToStep,
  analyzeResolution,
  applyStylePreset,
  calculateBucketForRatio,
  detectMatchingStylePreset,
  evaluateParamImpacts,
  formatComfyParamsSummary,
  normalizeComfyGenParams,
  swapResolution,
  type ComfyGenParams,
  type ComfyParamsKnowledgeBase,
  type ParamImpactReport,
  type ParamsSummaryFormat,
  type PixelBudgetConfig,
  type ResolutionMetrics,
  type StyleParamPreset,
} from '@/core'

export const useParamsStore = defineStore('params', () => {
  const profile = ILLUSTRIOUS_COMFYUI_PROFILE

  const params = ref<ComfyGenParams>({
    ...profile.paramSpec.defaultParams,
  })
  const knowledgeBase = ref<ComfyParamsKnowledgeBase | null>(null)
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const pixelBudget = computed<PixelBudgetConfig>(
    () => knowledgeBase.value?.pixelBudget ?? DEFAULT_PIXEL_BUDGET,
  )

  const resolutionMetrics = computed<ResolutionMetrics>(() =>
    analyzeResolution(params.value.width, params.value.height, pixelBudget.value),
  )

  const matchedPreset = computed<StyleParamPreset | undefined>(() => {
    const kb = knowledgeBase.value
    if (!kb) return undefined
    return detectMatchingStylePreset(params.value, kb.stylePresets)
  })

  const impactReport = computed<ParamImpactReport | null>(() => {
    const kb = knowledgeBase.value
    if (!kb) return null
    return evaluateParamImpacts(params.value, kb)
  })

  function getFormattedSummary(format: ParamsSummaryFormat = 'text'): string {
    return formatComfyParamsSummary(params.value, {
      format,
      presetName: matchedPreset.value?.name,
      profileId: profile.id,
      pixelBudget: pixelBudget.value,
    })
  }

  const summaryText = computed(() => getFormattedSummary('text'))
  const summaryJson = computed(() => getFormattedSummary('comfy_json'))
  const summaryCompact = computed(() => getFormattedSummary('compact'))

  function syncMatchedPresetId(): void {
    const matched = matchedPreset.value
    params.value.stylePresetId = matched?.id
  }

  function setKnowledgeBase(kb: ComfyParamsKnowledgeBase): void {
    knowledgeBase.value = kb
    loaded.value = true
    loading.value = false
    error.value = null
    syncMatchedPresetId()
  }

  async function loadKnowledgeBase(baseUrl?: string): Promise<void> {
    if (loaded.value || loading.value) return
    loading.value = true
    error.value = null

    const prefix =
      baseUrl ??
      (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
        ? import.meta.env.BASE_URL
        : '/')
    const normalizedPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`

    try {
      const res = await fetch(`${normalizedPrefix}data/comfy-params.json`)
      if (!res.ok) {
        throw new Error(`Failed to load comfy-params.json (HTTP ${res.status})`)
      }
      const payload = (await res.json()) as ComfyParamsKnowledgeBase
      knowledgeBase.value = payload
      loaded.value = true
      syncMatchedPresetId()
    } catch (err) {
      error.value = err instanceof Error ? err.message : '生图参数知识库加载失败'
    } finally {
      loading.value = false
    }
  }

  function setResolution(width: number, height: number, snapToStep = true): void {
    const budget = pixelBudget.value
    const nextW = snapToStep
      ? alignToStep(width, budget.pixelStep, budget.minResolution, budget.maxResolution)
      : Math.round(Math.min(budget.maxResolution, Math.max(budget.minResolution, width)))
    const nextH = snapToStep
      ? alignToStep(height, budget.pixelStep, budget.minResolution, budget.maxResolution)
      : Math.round(Math.min(budget.maxResolution, Math.max(budget.minResolution, height)))

    params.value.width = nextW
    params.value.height = nextH
    syncMatchedPresetId()
  }

  function stepResolution(axis: 'width' | 'height', deltaSteps: number): void {
    const budget = pixelBudget.value
    const nextVal = params.value[axis] + deltaSteps * budget.pixelStep
    const aligned = alignToStep(
      nextVal,
      budget.pixelStep,
      budget.minResolution,
      budget.maxResolution,
    )
    params.value[axis] = aligned
    syncMatchedPresetId()
  }

  function swapDimensions(): void {
    const swapped = swapResolution(params.value.width, params.value.height)
    params.value.width = swapped.width
    params.value.height = swapped.height
    syncMatchedPresetId()
  }

  function applyAspectPreset(presetId: string): boolean {
    const preset = knowledgeBase.value?.aspectPresets.find((p) => p.id === presetId)
    if (!preset) return false
    params.value.width = preset.width
    params.value.height = preset.height
    syncMatchedPresetId()
    return true
  }

  function applyCustomRatio(
    ratioWidth: number,
    ratioHeight: number,
    targetPixels?: number,
  ): ResolutionMetrics {
    const budget = pixelBudget.value
    const metrics = calculateBucketForRatio(ratioWidth, ratioHeight, {
      ...budget,
      targetPixels: targetPixels ?? budget.targetPixels,
    })
    params.value.width = metrics.width
    params.value.height = metrics.height
    syncMatchedPresetId()
    return metrics
  }

  function updateParam<K extends keyof ComfyGenParams>(
    key: K,
    value: ComfyGenParams[K],
  ): void {
    const next = normalizeComfyGenParams(
      {
        ...params.value,
        [key]: value,
      },
      profile.paramSpec,
    )
    params.value = next
    if (key !== 'notes') {
      syncMatchedPresetId()
    }
  }

  function applyStylePresetById(presetId: string): boolean {
    const preset = knowledgeBase.value?.stylePresets.find((p) => p.id === presetId)
    if (!preset) return false
    params.value = applyStylePreset(params.value, preset)
    return true
  }

  function setParams(next: Partial<ComfyGenParams>): void {
    params.value = normalizeComfyGenParams(next, profile.paramSpec)
    syncMatchedPresetId()
  }

  function resetToDefaults(): void {
    params.value = {
      ...profile.paramSpec.defaultParams,
    }
    syncMatchedPresetId()
  }

  return {
    profile,
    params,
    knowledgeBase,
    loaded,
    loading,
    error,
    pixelBudget,
    resolutionMetrics,
    matchedPreset,
    impactReport,
    summaryText,
    summaryJson,
    summaryCompact,
    getFormattedSummary,
    setKnowledgeBase,
    loadKnowledgeBase,
    setResolution,
    stepResolution,
    swapDimensions,
    applyAspectPreset,
    applyCustomRatio,
    updateParam,
    applyStylePresetById,
    setParams,
    resetToDefaults,
  }
})
