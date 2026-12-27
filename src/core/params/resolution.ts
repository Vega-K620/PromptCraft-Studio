import type {
  PixelBudgetConfig,
  ResolutionMetrics,
  ResolutionOrientation,
  ResolutionTier,
} from './types'

export const DEFAULT_PIXEL_BUDGET: Readonly<PixelBudgetConfig> = Object.freeze({
  targetPixels: 1_048_576, // 1024 x 1024 (~1MP Illustrious / SDXL training center)
  pixelStep: 64,
  minResolution: 512,
  maxResolution: 2048,
  optimalBandRatio: [0.85, 1.18] as [number, number],
})

const COMMON_RATIOS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '1:1', value: 1 },
  { label: '2:3', value: 2 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '3:4', value: 3 / 4 },
  { label: '4:3', value: 4 / 3 },
  { label: '4:5', value: 4 / 5 },
  { label: '5:4', value: 5 / 4 },
  { label: '9:16', value: 9 / 16 },
  { label: '16:9', value: 16 / 9 },
  { label: '9:21', value: 9 / 21 },
  { label: '21:9', value: 21 / 9 },
]

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y !== 0) {
    const t = y
    y = x % y
    x = t
  }
  return x || 1
}

function resolveBudget(config?: Partial<PixelBudgetConfig>): PixelBudgetConfig {
  return {
    targetPixels:
      config?.targetPixels && config.targetPixels > 0
        ? config.targetPixels
        : DEFAULT_PIXEL_BUDGET.targetPixels,
    pixelStep:
      config?.pixelStep && config.pixelStep > 0
        ? Math.round(config.pixelStep)
        : DEFAULT_PIXEL_BUDGET.pixelStep,
    minResolution:
      config?.minResolution && config.minResolution > 0
        ? Math.round(config.minResolution)
        : DEFAULT_PIXEL_BUDGET.minResolution,
    maxResolution:
      config?.maxResolution && config.maxResolution > 0
        ? Math.round(config.maxResolution)
        : DEFAULT_PIXEL_BUDGET.maxResolution,
    optimalBandRatio: config?.optimalBandRatio ?? DEFAULT_PIXEL_BUDGET.optimalBandRatio,
  }
}

/**
 * Snaps a dimension value to the nearest multiple of `step` within `[min, max]`.
 */
export function alignToStep(
  value: number,
  step = DEFAULT_PIXEL_BUDGET.pixelStep,
  min = DEFAULT_PIXEL_BUDGET.minResolution,
  max = DEFAULT_PIXEL_BUDGET.maxResolution,
): number {
  const safeStep = step > 0 ? Math.round(step) : 64
  const minAligned = Math.ceil(min / safeStep) * safeStep
  const maxAligned = Math.floor(max / safeStep) * safeStep
  if (!Number.isFinite(value)) return minAligned

  const snapped = Math.round(value / safeStep) * safeStep
  return Math.min(maxAligned, Math.max(minAligned, snapped))
}

export function formatExactRatio(width: number, height: number): string {
  const safeW = Math.max(1, Math.round(width))
  const safeH = Math.max(1, Math.round(height))
  const divisor = gcd(safeW, safeH)
  return `${safeW / divisor}:${safeH / divisor}`
}

export function formatFriendlyRatio(width: number, height: number): string {
  const safeW = Math.max(1, width)
  const safeH = Math.max(1, height)
  const decimal = safeW / safeH
  const exact = formatExactRatio(safeW, safeH)

  let closest: { label: string; relError: number } | null = null
  for (const candidate of COMMON_RATIOS) {
    const relError = Math.abs(decimal - candidate.value) / candidate.value
    if (!closest || relError < closest.relError) {
      closest = { label: candidate.label, relError }
    }
  }

  if (closest && closest.relError <= 0.001) {
    return closest.label
  }
  if (closest && closest.relError <= 0.045) {
    return `≈${closest.label}`
  }
  return exact
}

export function getResolutionOrientation(
  width: number,
  height: number,
): ResolutionOrientation {
  if (width === height) return 'square'
  return width > height ? 'landscape' : 'portrait'
}

export function classifyResolutionTier(
  pixelRatio: number,
  optimalBandRatio: [number, number] = DEFAULT_PIXEL_BUDGET.optimalBandRatio,
): ResolutionTier {
  const [low, high] = optimalBandRatio
  if (pixelRatio < low) return 'below_1mp'
  if (pixelRatio <= high) return 'optimal_1mp'
  if (pixelRatio <= 1.7) return 'above_1mp'
  return 'highres'
}

/**
 * Computes objective pixel metrics and ~1MP training-bucket deviation for any resolution.
 */
export function analyzeResolution(
  width: number,
  height: number,
  config?: Partial<PixelBudgetConfig>,
): ResolutionMetrics {
  const budget = resolveBudget(config)
  const safeW = Math.max(64, Math.round(Number.isFinite(width) ? width : 1024))
  const safeH = Math.max(64, Math.round(Number.isFinite(height) ? height : 1024))

  const totalPixels = safeW * safeH
  const megapixels = Math.round((totalPixels / 1_000_000) * 100) / 100
  const pixelRatio = totalPixels / budget.targetPixels
  const deviationPercent = Math.round((pixelRatio - 1) * 1000) / 10
  const isStepAligned = safeW % budget.pixelStep === 0 && safeH % budget.pixelStep === 0

  return {
    width: safeW,
    height: safeH,
    totalPixels,
    megapixels,
    targetPixels: budget.targetPixels,
    pixelRatio: Math.round(pixelRatio * 1000) / 1000,
    deviationPercent,
    isStepAligned,
    pixelStep: budget.pixelStep,
    orientation: getResolutionOrientation(safeW, safeH),
    exactRatio: formatExactRatio(safeW, safeH),
    friendlyRatio: formatFriendlyRatio(safeW, safeH),
    decimalRatio: Math.round((safeW / safeH) * 1000) / 1000,
    tier: classifyResolutionTier(pixelRatio, budget.optimalBandRatio),
  }
}

/**
 * Calculates the nearest 64px-aligned `(width, height)` resolution bucket for an
 * arbitrary aspect ratio (`ratioWidth : ratioHeight`) targeting ~1MP (`targetPixels`).
 */
export function calculateBucketForRatio(
  ratioWidth: number,
  ratioHeight: number,
  config?: Partial<PixelBudgetConfig>,
): ResolutionMetrics {
  const budget = resolveBudget(config)
  const safeRW = Number.isFinite(ratioWidth) && ratioWidth > 0 ? ratioWidth : 1
  const safeRH = Number.isFinite(ratioHeight) && ratioHeight > 0 ? ratioHeight : 1
  const targetRatio = safeRW / safeRH

  const idealWidth = Math.sqrt(budget.targetPixels * targetRatio)
  const idealHeight = Math.sqrt(budget.targetPixels / targetRatio)

  const baseW = alignToStep(
    idealWidth,
    budget.pixelStep,
    budget.minResolution,
    budget.maxResolution,
  )
  const baseH = alignToStep(
    idealHeight,
    budget.pixelStep,
    budget.minResolution,
    budget.maxResolution,
  )

  let bestW = baseW
  let bestH = baseH
  let bestScore = Number.POSITIVE_INFINITY

  for (let dw = -2; dw <= 2; dw += 1) {
    const candidateW = alignToStep(
      baseW + dw * budget.pixelStep,
      budget.pixelStep,
      budget.minResolution,
      budget.maxResolution,
    )
    for (let dh = -2; dh <= 2; dh += 1) {
      const candidateH = alignToStep(
        baseH + dh * budget.pixelStep,
        budget.pixelStep,
        budget.minResolution,
        budget.maxResolution,
      )
      const actualRatio = candidateW / candidateH
      const ratioError = Math.abs(Math.log(actualRatio / targetRatio))
      const areaError = Math.abs(candidateW * candidateH - budget.targetPixels) / budget.targetPixels
      // Favor close aspect ratio while staying tightly anchored to the target pixel budget
      const score = ratioError * 1.45 + areaError * 1.0

      if (score < bestScore) {
        bestScore = score
        bestW = candidateW
        bestH = candidateH
      }
    }
  }

  return analyzeResolution(bestW, bestH, budget)
}

export function swapResolution(
  width: number,
  height: number,
): { width: number; height: number } {
  return { width: height, height: width }
}
