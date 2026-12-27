import type {
  ComfyGenParams,
  ComfySamplerName,
  ComfySchedulerName,
} from '../types/models'

export type AspectPresetTier = 'standard_1mp' | 'highres_ref'

export type ResolutionOrientation = 'portrait' | 'landscape' | 'square'

export type ResolutionTier = 'below_1mp' | 'optimal_1mp' | 'above_1mp' | 'highres'

export interface PixelBudgetConfig {
  /** Target training pixel count (e.g. 1,048,576 for Illustrious ~1MP). */
  targetPixels: number
  /** Resolution grid step in pixels (e.g. 64). */
  pixelStep: number
  minResolution: number
  maxResolution: number
  /** Lower and upper ratio bounds relative to targetPixels considered inside the optimal ~1MP band. */
  optimalBandRatio: [number, number]
}

export interface AspectRatioPreset {
  id: string
  label: string
  ratioLabel: string
  width: number
  height: number
  tier: AspectPresetTier
  orientation: ResolutionOrientation
  framingNote: string
}

export interface VisualTraitItem {
  dimension: string
  effect: string
}

export interface NumericRangeEffect {
  id: string
  min: number
  max: number
  label: string
  summary: string
  traits: VisualTraitItem[]
}

export type SamplerFamily = 'ancestral' | 'ode' | 'sde' | 'multistep'

export interface SamplerOptionInfo {
  name: ComfySamplerName
  label: string
  family: SamplerFamily
  stochastic: boolean
  convergence: 'convergent' | 'evolving'
  speedTier: 'fast' | 'medium' | 'slow'
  summary: string
  visualEffects: {
    linework: string
    color: string
    detail: string
    reproducibility: string
  }
  pairedSchedulers: ComfySchedulerName[]
}

export interface SchedulerOptionInfo {
  name: ComfySchedulerName
  label: string
  noiseCurve: string
  summary: string
  visualEffects: {
    contrast: string
    detail: string
    highlightShadow: string
    stability: string
  }
}

export type StylePresetCategory = 'txt2img' | 'hires' | 'debug'

export interface StyleParamPreset {
  id: string
  name: string
  tagline: string
  category: StylePresetCategory
  tags: string[]
  /** Objective description of the visual characteristics produced by this parameter combination. */
  objectiveProfile: string
  params: Omit<ComfyGenParams, 'stylePresetId' | 'notes'>
}

export interface ComfyParamsKnowledgeBase {
  version: string
  profileId: string
  pixelBudget: PixelBudgetConfig
  aspectPresets: AspectRatioPreset[]
  resolutionBands: NumericRangeEffect[]
  stepsRanges: NumericRangeEffect[]
  cfgRanges: NumericRangeEffect[]
  samplers: SamplerOptionInfo[]
  schedulers: SchedulerOptionInfo[]
  denoiseRanges: NumericRangeEffect[]
  sNoiseRanges: NumericRangeEffect[]
  stylePresets: StyleParamPreset[]
}

export interface ResolutionMetrics {
  width: number
  height: number
  totalPixels: number
  megapixels: number
  targetPixels: number
  pixelRatio: number
  /** Percentage difference from targetPixels (e.g. -3.5 means 3.5% below 1MP). */
  deviationPercent: number
  isStepAligned: boolean
  pixelStep: number
  orientation: ResolutionOrientation
  exactRatio: string
  friendlyRatio: string
  decimalRatio: number
  tier: ResolutionTier
}

export type ParamImpactKey =
  | 'resolution'
  | 'steps'
  | 'cfg'
  | 'sampler'
  | 'scheduler'
  | 'denoise'
  | 'sNoise'

export interface ParamImpactCard {
  key: ParamImpactKey
  title: string
  comfyField: string
  currentValueLabel: string
  bandLabel: string
  summary: string
  traits: VisualTraitItem[]
}

export interface ParamImpactReport {
  resolution: ResolutionMetrics
  cards: ParamImpactCard[]
  /** Concise objective characteristics derived directly from active settings (no subjective judgment). */
  objectiveTags: string[]
  matchedPreset?: StyleParamPreset
  activeSampler?: SamplerOptionInfo
  activeScheduler?: SchedulerOptionInfo
}

export type ParamsSummaryFormat = 'text' | 'comfy_json' | 'compact'

export interface FormatComfyParamsOptions {
  format?: ParamsSummaryFormat
  presetName?: string
  profileId?: string
  pixelBudget?: Partial<PixelBudgetConfig>
}
