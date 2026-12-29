/**
 * Core domain data contracts for PromptCraft Studio.
 * Pure TypeScript — zero Vue / DOM coupling.
 */

export type ZonePolarity = 'positive' | 'negative'

/**
 * Standard 8 zones for the built-in `illustrious-comfyui` profile.
 * Default ordering follows recommended Illustrious SDXL prompt hierarchy.
 */
export const ILLUSTRIOUS_ZONE_IDS = [
  'quality',
  'subject',
  'artist_style',
  'character',
  'appearance',
  'action_expression',
  'scene_lighting',
  'negative',
] as const

export type IllustriousZoneId = (typeof ILLUSTRIOUS_ZONE_IDS)[number]

/**
 * Default ZoneId union used across PromptCraft Studio.
 * Generic APIs accept `TZoneId extends string = ZoneId` so future profiles
 * (e.g. Pony, Flux, SD3.5) can define their own zone vocabularies cleanly.
 */
export type ZoneId = IllustriousZoneId

export interface TagTokenItem {
  id: string
  kind: 'tag'
  /**
   * Normalized base tag without outer weight parentheses or manual backslash escapes
   * (e.g. `rem_(re:zero)` or `long_hair`).
   */
  raw: string
  zh?: string
  weight: number
  muted: boolean
  catalogId?: string
}

export interface DynamicOptionItem {
  id: string
  raw: string
  zh?: string
  muted: boolean
}

export interface DynamicTokenItem {
  id: string
  kind: 'dynamic'
  options: DynamicOptionItem[]
  weight: number
  muted: boolean
}

export interface BreakTokenItem {
  id: string
  kind: 'break'
  muted: boolean
}

export interface LoraTokenItem {
  id: string
  kind: 'lora'
  name: string
  weight: number
  muted: boolean
}

export type PromptTokenItem =
  | TagTokenItem
  | DynamicTokenItem
  | BreakTokenItem
  | LoraTokenItem

export interface ZoneTrack<TZoneId extends string = ZoneId> {
  zoneId: TZoneId
  items: PromptTokenItem[]
  /** When true, all tokens inside this zone are muted for output & conflict locks. */
  muted: boolean
  collapsed?: boolean
}

export interface PromptDocument<TZoneId extends string = ZoneId> {
  profileId: string
  zoneOrder: TZoneId[]
  tracks: Record<TZoneId, ZoneTrack<TZoneId>>
}

export type TagFormatMode = 'space' | 'underscore'

export type PromptClientId =
  | 'comfyui'
  | 'webui'
  | 'swarmui'
  | 'invokeai'
  | 'novelai'
  | 'plain-api'

export type WeightSyntaxMode = 'comfy' | 'invokeai' | 'nai-braces' | 'nai-v4' | 'none'

export type DynamicSyntaxMode = 'braces' | 'swarm-random' | 'nai-bars' | 'plain-first'

export type ArtistPrefixMode = 'none' | 'at' | 'artist_colon'

export interface SyntaxOptions {
  /** Output tag word separator style. Illustrious default is `'space'`. */
  formatMode: TagFormatMode
  /** Escape internal `(` and `)` as `\(` and `\)` during serialization. */
  escapeParentheses: boolean
  /** Emit `BREAK` tokens when active. */
  enableBreak: boolean
  /** Emit `<lora:name:weight>` tokens when active. */
  enableLora: boolean
  /**
   * If true, a dynamic block with only 1 active (unmuted) option outputs that option
   * directly instead of wrapping it in `{option}`. Default is `false` (preserve `{option}` or explicit choice).
   */
  simplifySingleDynamicOption: boolean
  /** Join separator between tokens. Default `', '`. */
  separator: string
  /** Weight serialization dialect. Default `'comfy'` -> `(tag:1.15)`. */
  weightSyntax?: WeightSyntaxMode
  /** Dynamic choice serialization dialect. Default `'braces'` -> `{a|b|c}`. */
  dynamicSyntax?: DynamicSyntaxMode
  /** Artist tag prefix conversion inside `artist_style` zone. Default `'none'`. */
  artistPrefixMode?: ArtistPrefixMode
  /** Smart punctuation joining for prose sentences (e.g. Flux / Anima / SD3.5). Default `false`. */
  naturalLanguageJoin?: boolean
  /** Optional additional symbols/kaomoji whose underscores must never be turned into spaces. */
  preserveUnderscoreWhitelist?: readonly string[]
}

export interface CuratedTagEntry<TZoneId extends string = ZoneId> {
  id: string
  /** Normalized canonical Danbooru tag, e.g. `"long_hair"`. */
  tag: string
  /** Chinese display label, e.g. `"长发"`. */
  zh: string
  /** Standard zone ID this entry belongs to. */
  zoneId: TZoneId
  /** Semantic subgroup ID within the zone, e.g. `"hair_length"`. */
  subGroupId: string
  /** Human-readable subgroup label, e.g. `"发长"`. */
  subGroupLabel: string
  /** Mutually exclusive group ID (only one active tag allowed at a time). */
  mutexGroup?: string
  /** Cross-group explicit conflicting canonical tags (computed symmetrically). */
  conflicts?: string[]
  /** Search aliases (Chinese colloquial terms / English abbreviations). */
  aliases?: string[]
  /** Danbooru tag popularity / frequency reference. */
  frequency?: number
  /** Optional concise note. */
  desc?: string
}

export type CatalogTagAvailabilityState =
  | 'available'
  | 'selected_hidden'
  | 'conflicted_disabled'

export type ConflictReasonType = 'mutex' | 'explicit'

export interface ConflictReason {
  tag: string
  normalizedKey: string
  zh?: string
  reasonType: ConflictReasonType
  mutexGroup?: string
  sourceZoneId?: string
  sourceTokenId?: string
}

export interface CatalogTagState<TZoneId extends string = ZoneId> {
  entry: CuratedTagEntry<TZoneId>
  normalizedKey: string
  state: CatalogTagAvailabilityState
  conflictReasons: ConflictReason[]
}

export type DanbooruTagCategory =
  | 'general'
  | 'artist'
  | 'character'
  | 'copyright'
  | 'meta'
  | 'quality'

export interface DanbooruIndexEntry<TZoneId extends string = ZoneId> {
  tag: string
  zh: string
  aliases?: string[]
  category: DanbooruTagCategory
  zoneHint: TZoneId
  frequency: number
}

export const COMFY_SAMPLER_NAMES = [
  'euler',
  'euler_cfg_pp',
  'euler_ancestral',
  'euler_ancestral_cfg_pp',
  'heun',
  'heunpp2',
  'exp_heun_2_x0',
  'exp_heun_2_x0_sde',
  'dpm_2',
  'dpm_2_ancestral',
  'lms',
  'ab3',
  'dpm_fast',
  'dpm_adaptive',
  'dpmpp_2s_ancestral',
  'dpmpp_2s_ancestral_cfg_pp',
  'dpmpp_sde',
  'dpmpp_sde_gpu',
  'dpmpp_2m',
  'dpmpp_2m_cfg_pp',
  'dpmpp_2m_sde',
  'dpmpp_2m_sde_gpu',
  'dpmpp_2m_sde_heun',
  'dpmpp_2m_sde_heun_gpu',
  'dpmpp_3m_sde',
  'dpmpp_3m_sde_gpu',
  'ddpm',
  'lcm',
  'ipndm',
  'ipndm_v',
  'deis',
  'cfgpp_ud10_ab',
  'res_multistep',
  'res_multistep_cfg_pp',
  'res_multistep_ancestral',
  'res_multistep_ancestral_cfg_pp',
  'gradient_estimation',
  'gradient_estimation_cfg_pp',
  'er_sde',
  'seeds_2',
  'seeds_3',
  'sa_solver',
  'sa_solver_pece',
  'ddim',
  'uni_pc',
  'uni_pc_bh2',
] as const

export type ComfySamplerName = (typeof COMFY_SAMPLER_NAMES)[number]

export const COMFY_SCHEDULER_NAMES = [
  'simple',
  'sgm_uniform',
  'karras',
  'exponential',
  'ddim_uniform',
  'beta',
  'normal',
  'linear_quadratic',
  'kl_optimal',
] as const

export type ComfySchedulerName = (typeof COMFY_SCHEDULER_NAMES)[number]

export interface ComfyGenParams {
  width: number
  height: number
  steps: number
  cfg: number
  sampler: ComfySamplerName
  scheduler: ComfySchedulerName
  denoise: number
  sNoise: number
  stylePresetId?: string
  notes?: string
}

export type LintSeverity = 'error' | 'warning' | 'info'

export type LintIssueCode =
  | 'duplicate_tag'
  | 'polarity_conflict'
  | 'unclosed_paren'
  | 'unmatched_closing_paren'
  | 'unclosed_brace'
  | 'unmatched_closing_brace'
  | 'invalid_weight'
  | 'empty_dynamic_block'
  | 'malformed_lora'
  | 'clip_chunk_boundary'

export interface LintTokenLocation {
  zoneId: string
  tokenId: string
  polarity: ZonePolarity
  raw: string
}

export interface LintIssue {
  id: string
  code: LintIssueCode
  severity: LintSeverity
  message: string
  /** Normalized tag key or raw excerpt relevant to this issue. */
  subject?: string
  /** All involved token locations (useful for jump-to or deduplicate actions). */
  locations: LintTokenLocation[]
}

export interface ClipChunkBreakdown {
  chunkIndex: number
  tokensUsed: number
  chunkCapacity: number
}

export interface ClipTokenEstimate {
  /** Estimated CLIP BPE token count (excluding BOS/EOS framing tokens). */
  estimatedTokens: number
  /** Standard CLIP chunk size (75 for SDXL / Illustrious). */
  chunkSize: number
  /** Total 75-token chunks occupied (minimum 1 when non-empty, 0 when empty). */
  chunkCount: number
  /** Remaining token budget inside the active chunk before crossing the next boundary. */
  remainingInCurrentChunk: number
  /** Utilization ratio of the current chunk (0..1). */
  currentChunkUtilization: number
  /** Per-chunk breakdown for visualization bars. */
  chunks: ClipChunkBreakdown[]
}

export interface LintReport {
  issues: LintIssue[]
  errorCount: number
  warningCount: number
  infoCount: number
  positiveTokens: ClipTokenEstimate
  negativeTokens: ClipTokenEstimate
}
