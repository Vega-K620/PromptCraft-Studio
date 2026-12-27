import type {
  ComfyGenParams,
  CuratedTagEntry,
  DanbooruIndexEntry,
  PromptTokenItem,
  SyntaxOptions,
  ZoneId,
  ZonePolarity,
} from '../types'

export type PngTextChunkType = 'tEXt' | 'iTXt' | 'zTXt'

export interface PngTextChunk {
  type: PngTextChunkType
  keyword: string
  text: string
  compressed: boolean
  languageTag?: string
  translatedKeyword?: string
}

export interface PngReadResult {
  width?: number
  height?: number
  chunks: PngTextChunk[]
  textMap: Record<string, string>
}

export type ComfyTextRoleHint = 'positive' | 'negative' | 'unknown'

export interface ComfyTextNodeCandidate {
  /** Stable unique ID combining nodeId and input field, e.g. `"6:text"` or `"6:text_g"`. */
  id: string
  nodeId: string
  classType: string
  title: string
  field: string
  text: string
  roleHint: ComfyTextRoleHint
  /** Descriptions of downstream sampler connections (e.g. `"KSampler #3 (positive)"`). */
  connectedSamplers: string[]
  source: 'prompt_api' | 'workflow_ui'
}

export interface ComfyExtractedMetaInfo {
  checkpoint?: string
  seed?: number
  samplerNodeTitle?: string
  samplerNodeType?: string
  nodeCount: number
}

export interface PngImportParseResult {
  ok: boolean
  error?: string
  imageWidth?: number
  imageHeight?: number
  hasPromptMetadata: boolean
  hasWorkflowMetadata: boolean
  textNodes: ComfyTextNodeCandidate[]
  suggestedPositiveNodeId: string | null
  suggestedNegativeNodeId: string | null
  extractedParams: Partial<ComfyGenParams>
  extractedParamSources: Partial<Record<keyof ComfyGenParams, string>>
  metaInfo: ComfyExtractedMetaInfo
  warnings: string[]
}

export type ClassificationSource =
  | 'curated'
  | 'danbooru'
  | 'heuristic'
  | 'negative_polarity'
  | 'fallback'

export type ClassificationConfidence = 'exact' | 'heuristic' | 'fallback'

export interface ClassifiedTokenItem<TZoneId extends string = ZoneId> {
  /** Stable item ID for interactive preview overrides. */
  id: string
  token: PromptTokenItem
  polarity: ZonePolarity
  zoneId: TZoneId
  source: ClassificationSource
  confidence: ClassificationConfidence
  reason: string
}

export interface ClassificationSummary {
  total: number
  positiveCount: number
  negativeCount: number
  exactCount: number
  heuristicCount: number
  fallbackCount: number
}

export interface ClassifyCatalogSource<TZoneId extends string = ZoneId> {
  curatedEntries: readonly CuratedTagEntry<TZoneId>[]
  danbooruIndex: readonly DanbooruIndexEntry<TZoneId>[]
}

export interface ClassifyPromptsOptions {
  syntaxOptions?: Partial<SyntaxOptions>
  fallbackPositiveZone?: ZoneId
  createId?: () => string
}

export interface ClassifiedPromptResult<TZoneId extends string = ZoneId> {
  items: ClassifiedTokenItem<TZoneId>[]
  summary: ClassificationSummary
}
