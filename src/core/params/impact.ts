import type { ComfyGenParams } from '../types/models'
import type { ProfileParamSpec } from '../types/profile'
import { ILLUSTRIOUS_COMFYUI_PROFILE } from '../types/profiles'
import { analyzeResolution } from './resolution'
import type {
  ComfyParamsKnowledgeBase,
  NumericParamKey,
  NumericRangeEffect,
  ParamDirectionGuide,
  ParamImpactCard,
  ParamImpactReport,
  StyleParamPreset,
} from './types'

export const DEFAULT_DIRECTION_GUIDES: Readonly<Record<NumericParamKey, ParamDirectionGuide>> =
  Object.freeze({
    resolution: {
      lowLabel: '拉低分辨率 (< 1MP)',
      lowStyle: '大色块与剪影更概括、笔触偏草图轻盈，微小五官和复杂装饰自动简化，推理速度更快。',
      highLabel: '拉高分辨率 (> 1MP / 高分)',
      highStyle:
        '线稿锐度、发丝与服饰微纹理密度提升、视野更开阔；直出超过 1MP 过多易出现构图元素重复，通常用于二阶段放大精修。',
    },
    steps: {
      lowLabel: '拉低步数 (如 12–20)',
      lowStyle: '笔触概括轻快、色块干净利落，略带平涂或草绘松弛感，细节收敛较少且出图更快。',
      highLabel: '拉高步数 (如 32–50+)',
      highStyle:
        '发丝、衣褶、厚涂笔触与光影渐变更紧实细腻；确定性采样器后期趋于定型，随机型（Ancestral / SDE）会持续演化微纹理。',
    },
    cfg: {
      lowLabel: '拉低 CFG (如 2.5–4.5)',
      lowStyle:
        '低饱和、低对比、柔光灰调与水彩/电影空气感更强，轮廓柔和自然，模型自由发挥度高、少见生硬黑边。',
      highLabel: '拉高 CFG (如 7.0–12+)',
      highStyle:
        '高饱和、强明暗反差、赛璐璐硬边与视觉冲击力增强，严格紧扣细碎词条；过高易出现溢色、过锐、暗部死黑或海报过曝质感。',
    },
    denoise: {
      lowLabel: '拉低 Denoise (如 0.15–0.45)',
      lowStyle:
        '高度保留输入底图构图、姿势、五官与主色调，仅做轻微润色、去锯齿或二阶段高清线稿与材质锐化。',
      highLabel: '拉高 Denoise (如 0.65–1.00)',
      highStyle:
        '大幅重塑画风、光影与结构细节；达到 1.00 为纯文生图从零噪声生成，完全按提示词重新构图。',
    },
    sNoise: {
      lowLabel: '拉低 s_noise (< 1.00)',
      lowStyle:
        '画面表面更平滑洁净、噪点与杂讯减少，色块平顺通透、偏现代清爽平涂感，细微肌理同步收敛。',
      highLabel: '拉高 s_noise (> 1.00)',
      highStyle:
        '激发更活跃的发丝、织物肌理、手绘笔触与胶片颗粒感；过高则边缘变松散、出现明显粗糙噪点（主要对随机型采样器生效）。',
    },
  })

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

  const guides = {
    ...DEFAULT_DIRECTION_GUIDES,
    ...(kb.directionGuides ?? {}),
  }

  const cards: ParamImpactCard[] = [
    {
      key: 'resolution',
      title: '画幅与分辨率',
      comfyField: 'EmptyLatentImage (width × height)',
      currentValueLabel: `${resolution.width} × ${resolution.height} (${resolution.megapixels.toFixed(2)} MP · ${signedDeviation})`,
      bandLabel: resolutionBand?.label ?? `${resolution.friendlyRatio} 分辨率`,
      summary: '决定潜空间总像素预算与构图画幅比例。',
      directionGuide: guides.resolution,
      traits: [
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
      summary: '控制潜空间去噪迭代次数，调节画面概括度与精雕细琢程度。',
      directionGuide: guides.steps,
      traits: [],
    },
    {
      key: 'cfg',
      title: '提示词引导强度',
      comfyField: 'KSampler.cfg',
      currentValueLabel: `CFG ${params.cfg.toFixed(1)}`,
      bandLabel: cfgBand?.label ?? `CFG ${params.cfg.toFixed(1)}`,
      summary: '控制条件引导缩放系数，直接左右饱和度、明暗反差与边缘软硬。',
      directionGuide: guides.cfg,
      traits: [],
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
      summary: '控制输入潜图与初始噪声之间的重绘覆盖幅度。',
      directionGuide: guides.denoise,
      traits: [],
    },
    {
      key: 'sNoise',
      title: '采样噪声系数',
      comfyField: 's_noise (Sampler Noise)',
      currentValueLabel: `s_noise ${params.sNoise.toFixed(2)}`,
      bandLabel: sNoiseBand?.label ?? `s_noise ${params.sNoise.toFixed(2)}`,
      summary: '调节随机采样器每步注入噪声的强度倍率，控制画面平滑度与颗粒肌理。',
      directionGuide: guides.sNoise,
      traits:
        activeSampler && !activeSampler.stochastic
          ? [
              {
                dimension: '当前采样器特性',
                effect: `${activeSampler.name} 属确定性 ODE/多步采样器，步间无额外随机噪声注入，s_noise 主要在 Ancestral / SDE 采样器下产生明显质感变化`,
              },
            ]
          : [],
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
