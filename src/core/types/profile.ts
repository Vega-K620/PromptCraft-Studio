import type {
  ComfyGenParams,
  PromptClientId,
  SyntaxOptions,
  ZoneId,
  ZonePolarity,
} from './models'
import type { AspectRatioPreset, StyleParamPreset } from '../params/types'

export type PromptModelFamily =
  | 'illustrious'
  | 'anima'
  | 'noobai'
  | 'pony'
  | 'novelai'
  | 'flux'
  | 'sd35'
  | 'sdxl'
  | 'sd15'
  | 'custom'

export type ProfileCategory = 'anime' | 'dit_nl' | 'general'

export type SyntaxDialect =
  | 'comfyui-danbooru'
  | 'anima-hybrid'
  | 'pony-danbooru'
  | 'novelai-braces'
  | 'novelai-v4'
  | 'a1111-danbooru'
  | 'natural-language'
  | 'hybrid-natural'
  | (string & {})

export interface ZoneDefinition<TZoneId extends string = ZoneId> {
  id: TZoneId
  label: string
  labelEn: string
  description: string
  polarity: ZonePolarity
  defaultOrder: number
  /** Semantic color token hint for UI layers (not coupled to CSS classes). */
  accentToken: string
}

export interface ProfileQuickTagItem<TZoneId extends string = ZoneId> {
  raw: string
  zh: string
  zoneId: TZoneId
  desc?: string
}

export interface ProfileQuickTagGroup<TZoneId extends string = ZoneId> {
  id: string
  label: string
  items: readonly ProfileQuickTagItem<TZoneId>[]
}

export interface ProfileStarterToken<TZoneId extends string = ZoneId> {
  zoneId: TZoneId
  raw: string
  zh?: string
  weight?: number
}

export interface ProfileParamSpec {
  /** Target training pixel count (e.g. 1,048,576 for Illustrious ~1MP; 262,144 for SD 1.5 ~0.26MP). */
  targetPixelBudget: number
  /** Resolution grid step in pixels (e.g. 64 for SDXL, 32 for Anima). */
  pixelStep: number
  minResolution: number
  maxResolution: number
  /** Recommended weight step increment (e.g. 0.05). */
  weightStep: number
  minWeight: number
  maxWeight: number
  /** Token encoder chunk / window size (75 for CLIP, 256 for T5, 512 for Qwen-3). */
  clipChunkSize: number
  /** Objective label for the token meter (e.g. "CLIP 75" / "Qwen-3 512" / "T5 256"). */
  tokenEncoderLabel?: string
  defaultParams: ComfyGenParams
}

/**
 * Extensible profile contract separating model-specific zones, syntax dialect,
 * quick tags, starter templates, and parameter defaults from the core engines.
 */
export interface PromptProfile<TZoneId extends string = ZoneId> {
  id: string
  name: string
  shortName?: string
  category?: ProfileCategory
  accentToken?: string
  dialectLabel?: string
  description: string
  modelFamily: PromptModelFamily
  syntaxDialect: SyntaxDialect
  defaultClientId?: PromptClientId
  supportsNegative?: boolean
  supportsWeights?: boolean
  guidanceHint?: string
  defaultSyntaxOptions: Readonly<SyntaxOptions>
  zones: readonly ZoneDefinition<TZoneId>[]
  defaultZoneOrder: readonly TZoneId[]
  quickTagGroups?: readonly ProfileQuickTagGroup<TZoneId>[]
  starterTemplate?: readonly ProfileStarterToken<TZoneId>[]
  aspectPresets?: readonly AspectRatioPreset[]
  stylePresets?: readonly StyleParamPreset[]
  paramSpec: Readonly<ProfileParamSpec>
}

export interface BuiltinPromptProfile<TZoneId extends string = ZoneId>
  extends PromptProfile<TZoneId> {
  shortName: string
  category: ProfileCategory
  accentToken: string
  dialectLabel: string
  defaultClientId: PromptClientId
  supportsNegative: boolean
  supportsWeights: boolean
  guidanceHint: string
  starterTemplate: readonly ProfileStarterToken<TZoneId>[]
}
