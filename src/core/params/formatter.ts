import type { ComfyGenParams } from '../types/models'
import { analyzeResolution } from './resolution'
import type { FormatComfyParamsOptions } from './types'

/**
 * Formats `ComfyGenParams` into a copy-ready ComfyUI parameter summary
 * (`text`, `comfy_json`, or `compact`).
 */
export function formatComfyParamsSummary(
  params: ComfyGenParams,
  options: FormatComfyParamsOptions = {},
): string {
  const format = options.format ?? 'text'
  const profileId = options.profileId ?? 'illustrious-comfyui'
  const metrics = analyzeResolution(params.width, params.height, options.pixelBudget)

  if (format === 'compact') {
    const parts = [
      `${metrics.width}x${metrics.height} (${metrics.friendlyRatio}, ${metrics.megapixels.toFixed(2)}MP)`,
      `Steps ${params.steps}`,
      `CFG ${params.cfg.toFixed(1)}`,
      `${params.sampler} / ${params.scheduler}`,
      `Denoise ${params.denoise.toFixed(2)}`,
      `s_noise ${params.sNoise.toFixed(2)}`,
    ]
    if (options.presetName) {
      parts.push(`[${options.presetName}]`)
    }
    return parts.join(' | ')
  }

  if (format === 'comfy_json') {
    const payload: Record<string, unknown> = {
      profileId,
      latent: {
        width: metrics.width,
        height: metrics.height,
        megapixels: metrics.megapixels,
        aspectRatio: metrics.friendlyRatio,
        aligned64: metrics.isStepAligned,
      },
      ksampler: {
        steps: params.steps,
        cfg: Number(params.cfg.toFixed(1)),
        sampler_name: params.sampler,
        scheduler: params.scheduler,
        denoise: Number(params.denoise.toFixed(2)),
      },
      noise: {
        s_noise: Number(params.sNoise.toFixed(2)),
      },
    }
    if (params.stylePresetId) {
      payload.stylePresetId = params.stylePresetId
    }
    if (options.presetName) {
      payload.stylePresetName = options.presetName
    }
    if (params.notes && params.notes.trim()) {
      payload.notes = params.notes.trim()
    }
    return JSON.stringify(payload, null, 2)
  }

  // Default human-readable & ComfyUI node-aligned multi-line text summary
  const signedDev =
    metrics.deviationPercent >= 0
      ? `+${metrics.deviationPercent.toFixed(1)}%`
      : `${metrics.deviationPercent.toFixed(1)}%`

  const lines: string[] = [
    `# ComfyUI Generation Parameters (${profileId})`,
  ]
  if (options.presetName) {
    lines.push(`Preset       : ${options.presetName}`)
  }
  lines.push(
    `Resolution   : ${metrics.width} x ${metrics.height} (${metrics.friendlyRatio} | ${metrics.megapixels.toFixed(2)} MP, ${signedDev} vs 1MP)`,
    `Steps        : ${params.steps}`,
    `CFG          : ${params.cfg.toFixed(1)}`,
    `sampler_name : ${params.sampler}`,
    `scheduler    : ${params.scheduler}`,
    `denoise      : ${params.denoise.toFixed(2)}`,
    `s_noise      : ${params.sNoise.toFixed(2)}`,
  )
  if (params.notes && params.notes.trim()) {
    lines.push(`Notes        : ${params.notes.trim()}`)
  }

  return lines.join('\n')
}
