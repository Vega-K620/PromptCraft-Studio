import type { ComfyGenParams } from '../types/models'
import type { ProfileParamSpec } from '../types/profile'
import { ILLUSTRIOUS_COMFYUI_PROFILE } from '../types/profiles'
import { analyzeResolution } from './resolution'
import type {
  ComfyParamsKnowledgeBase,
  NumericRangeEffect,
  ParamImpactCard,
  ParamImpactReport,
  StyleParamPreset,
} from './types'

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/**
 * Normalizes and clamps partial `ComfyGenParams` safely against a profile spec.
 */
export function normalizeComfyGenParams(
  input: Partial<ComfyGenParams>,
  spec: ProfileParamSpec = ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec,
): ComfyGenParams {
  const fallback = spec.defaultParams
  return {
    width: Math.round(
      clamp(input.width ?? fallback.width, spec.minResolution, spec.maxResolution),
    ),
    height: Math.round(
      clamp(input.height ?? fallback.height, spec.minResolution, spec.maxResolution),
    ),
    steps: Math.round(clamp(input.steps ?? fallback.steps, 1, 100)),
    cfg: roundTo(clamp(input.cfg ?? fallback.cfg, 1.0, 20.0), 1),
    sampler: input.sampler ?? fallback.sampler,
    scheduler: input.scheduler ?? fallback.scheduler,
    denoise: roundTo(clamp(input.denoise ?? fallback.denoise, 0.0, 1.0), 2),
    sNoise: roundTo(clamp(input.sNoise ?? fallback.sNoise, 0.5, 1.5), 2),
    stylePresetId: input.stylePresetId,
    notes: input.notes,
  }
}

/**
 * Finds the matching numeric range entry, falling back gracefully to the nearest boundary range.
 */
export function findNumericRange(
  value: number,
  ranges: readonly NumericRangeEffect[],
): NumericRangeEffect | undefined {
  if (ranges.length === 0) return undefined
  const direct = ranges.find((r) => value >= r.min && value <= r.max)
  if (direct) return direct

  let nearest = ranges[0]!
  let minDistance = Number.POSITIVE_INFINITY
  for (const r of ranges) {
    const dist = value < r.min ? r.min - value : value > r.max ? value - r.max : 0
    if (dist < minDistance) {
      minDistance = dist
      nearest = r
    }
  }
  return nearest
}

/**
 * Applies a style parameter preset while preserving optional user notes.
 */
export function applyStylePreset(
  current: ComfyGenParams,
  preset: StyleParamPreset,
): ComfyGenParams {
  return {
    ...preset.params,
    stylePresetId: preset.id,
    notes: current.notes,
  }
}

/**
 * Detects whether the current parameters match one of the built-in style presets.
 */
export function detectMatchingStylePreset(
  params: ComfyGenParams,
  presets: readonly StyleParamPreset[],
): StyleParamPreset | undefined {
  return presets.find(
    (preset) =>
      preset.params.width === params.width &&
      preset.params.height === params.height &&
      preset.params.steps === params.steps &&
      Math.abs(preset.params.cfg - params.cfg) < 0.01 &&
      preset.params.sampler === params.sampler &&
      preset.params.scheduler === params.scheduler &&
      Math.abs(preset.params.denoise - params.denoise) < 0.005 &&
      Math.abs(preset.params.sNoise - params.sNoise) < 0.005,
  )
}

/**
 * Builds an objective visual impact report for all ComfyUI generation parameters.
 * Strictly descriptive (linework, color, composition, detail, convergence) — never prescriptive or lecturing.
 */
export function evaluateParamImpacts(
  params: ComfyGenParams,
  kb: ComfyParamsKnowledgeBase,
): ParamImpactReport {
  const resolution = analyzeResolution(params.width, params.height, kb.pixelBudget)
  const resolutionBand = findNumericRange(resolution.pixelRatio, kb.resolutionBands)
  const stepsBand = findNumericRange(params.steps, kb.stepsRanges)
  const cfgBand = findNumericRange(params.cfg, kb.cfgRanges)
  const denoiseBand = findNumericRange(params.denoise, kb.denoiseRanges)
  const sNoiseBand = findNumericRange(params.sNoise, kb.sNoiseRanges)

  const activeSampler = kb.samplers.find((s) => s.name === params.sampler)
  const activeScheduler = kb.schedulers.find((s) => s.name === params.scheduler)
  const matchedPreset = detectMatchingStylePreset(params, kb.stylePresets)

  const signedDeviation =
    resolution.deviationPercent >= 0
      ? `+${resolution.deviationPercent.toFixed(1)}%`
      : `${resolution.deviationPercent.toFixed(1)}%`

  const cards: ParamImpactCard[] = [
    {
      key: 'resolution',
      title: '画幅与像素桶',
      comfyField: 'EmptyLatentImage (width × height)',
      currentValueLabel: `${resolution.width} × ${resolution.height} (${resolution.megapixels.toFixed(2)} MP · ${signedDeviation})`,
      bandLabel: resolutionBand?.label ?? `${resolution.friendlyRatio} 分辨率`,
      summary:
        resolutionBand?.summary ??
        `当前画幅比例为 ${resolution.friendlyRatio}，总像素 ${resolution.totalPixels.toLocaleString('en-US')} px。`,
      traits: [
        ...(resolutionBand?.traits ?? []),
        {
          dimension: '对齐与朝向',
          effect: `${
            resolution.orientation === 'portrait'
              ? '竖幅构图'
              : resolution.orientation === 'landscape'
                ? '横幅构图'
                : '正方构图'
          } (${resolution.friendlyRatio}) · ${
            resolution.isStepAligned
              ? `符合 ${resolution.pixelStep}px 潜空间对齐`
              : `非 ${resolution.pixelStep}px 整数倍`
          }`,
        },
      ],
    },
    {
      key: 'steps',
      title: '迭代步数',
      comfyField: 'KSampler.steps',
      currentValueLabel: `${params.steps} steps`,
      bandLabel: stepsBand?.label ?? `${params.steps} Steps`,
      summary: stepsBand?.summary ?? '控制潜空间去噪迭代次数，影响细节展开程度与单图计算时间。',
      traits: stepsBand?.traits ?? [],
    },
    {
      key: 'cfg',
      title: '提示词引导强度',
      comfyField: 'KSampler.cfg',
      currentValueLabel: `CFG ${params.cfg.toFixed(1)}`,
      bandLabel: cfgBand?.label ?? `CFG ${params.cfg.toFixed(1)}`,
      summary: cfgBand?.summary ?? '控制条件与无条件预测的缩放系数，直接影响色彩饱和度、对比度与边缘锐度。',
      traits: cfgBand?.traits ?? [],
    },
    {
      key: 'sampler',
      title: '采样器',
      comfyField: 'KSampler.sampler_name',
      currentValueLabel: params.sampler,
      bandLabel: activeSampler ? activeSampler.label : params.sampler,
      summary:
        activeSampler?.summary ??
        'ComfyUI 采样求解算法，决定每步去噪的线条手感、纹理颗粒与收敛一致性。',
      traits: activeSampler
        ? [
            { dimension: '线条手感', effect: activeSampler.visualEffects.linework },
            { dimension: '色彩与光影', effect: activeSampler.visualEffects.color },
            { dimension: '细节质感', effect: activeSampler.visualEffects.detail },
            { dimension: '收敛与复现', effect: activeSampler.visualEffects.reproducibility },
          ]
        : [],
    },
    {
      key: 'scheduler',
      title: '噪声调度器',
      comfyField: 'KSampler.scheduler',
      currentValueLabel: params.scheduler,
      bandLabel: activeScheduler ? activeScheduler.label : params.scheduler,
      summary:
        activeScheduler?.summary ??
        '决定各迭代步之间的噪声衰减曲线分布，影响反差节奏与末段细节锐度。',
      traits: activeScheduler
        ? [
            { dimension: '噪声曲线', effect: activeScheduler.noiseCurve },
            { dimension: '明暗反差', effect: activeScheduler.visualEffects.contrast },
            { dimension: '细节展开', effect: activeScheduler.visualEffects.detail },
            { dimension: '高光阴影', effect: activeScheduler.visualEffects.highlightShadow },
          ]
        : [],
    },
    {
      key: 'denoise',
      title: '去噪幅度',
      comfyField: 'KSampler.denoise',
      currentValueLabel: params.denoise.toFixed(2),
      bandLabel: denoiseBand?.label ?? `Denoise ${params.denoise.toFixed(2)}`,
      summary: denoiseBand?.summary ?? '决定从初始噪声/输入潜图出发的重绘覆盖比例。',
      traits: denoiseBand?.traits ?? [],
    },
    {
      key: 'sNoise',
      title: '采样噪声特性',
      comfyField: 's_noise (Sampler Noise)',
      currentValueLabel: `s_noise ${params.sNoise.toFixed(2)}`,
      bandLabel: sNoiseBand?.label ?? `s_noise ${params.sNoise.toFixed(2)}`,
      summary:
        sNoiseBand?.summary ??
        '调节随机采样器每步注入噪声的标准差倍率，用于微调画面平滑度与高频颗粒质感。',
      traits: [
        ...(sNoiseBand?.traits ?? []),
        ...(activeSampler && !activeSampler.stochastic
          ? [
              {
                dimension: '当前采样器特性',
                effect: `${activeSampler.name} 属确定性 ODE/多步采样器，步间无额外随机噪声注入，s_noise 主要在 Ancestral / SDE 采样器下产生明显质感变化`,
              },
            ]
          : []),
      ],
    },
  ]

  const objectiveTags: string[] = []
  if (resolution.tier === 'optimal_1mp') {
    objectiveTags.push('标准 ~1MP 训练像素桶')
  } else if (resolution.tier === 'highres') {
    objectiveTags.push('高分参考 / 二阶段放大尺度')
  } else if (resolution.tier === 'above_1mp') {
    objectiveTags.push('高像素扩展档')
  } else {
    objectiveTags.push('轻量化低像素档')
  }

  if (activeSampler) {
    objectiveTags.push(activeSampler.stochastic ? '随机演化采样' : '确定性收敛采样')
  }
  if (params.denoise >= 0.99) {
    objectiveTags.push('纯文生图 (denoise 1.00)')
  } else if (params.denoise <= 0.48) {
    objectiveTags.push(`低重绘精修 (${params.denoise.toFixed(2)})`)
  } else {
    objectiveTags.push(`图生图/重绘 (${params.denoise.toFixed(2)})`)
  }
  if (matchedPreset) {
    objectiveTags.push(`匹配套餐：${matchedPreset.name}`)
  }

  return {
    resolution,
    cards,
    objectiveTags,
    matchedPreset,
    activeSampler,
    activeScheduler,
  }
}
