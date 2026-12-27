import type { ComfyGenParams, SyntaxOptions, ZoneId, ZonePolarity } from './models'

export type PromptModelFamily =
  | 'illustrious'
  | 'sdxl'
  | 'pony'
  | 'flux'
  | 'sd35'
  | 'custom'

export type SyntaxDialect =
  | 'comfyui-danbooru'
  | 'a1111-danbooru'
  | 'natural-language'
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

export interface ProfileParamSpec {
  /** Target training pixel count (e.g. 1,048,576 for Illustrious ~1MP). */
  targetPixelBudget: number
  /** Resolution grid step in pixels (e.g. 64). */
  pixelStep: number
  minResolution: number
  maxResolution: number
  /** Recommended weight step increment (e.g. 0.05). */
  weightStep: number
  minWeight: number
  maxWeight: number
  /** CLIP token chunk size (75 for SDXL / Illustrious). */
  clipChunkSize: number
  defaultParams: ComfyGenParams
}

/**
 * Extensible profile contract separating model-specific zones, syntax dialect,
 * and parameter defaults from the core editor & debugging engines.
 */
export interface PromptProfile<TZoneId extends string = ZoneId> {
  id: string
  name: string
  description: string
  modelFamily: PromptModelFamily
  syntaxDialect: SyntaxDialect
  defaultSyntaxOptions: Readonly<SyntaxOptions>
  zones: readonly ZoneDefinition<TZoneId>[]
  defaultZoneOrder: readonly TZoneId[]
  paramSpec: Readonly<ProfileParamSpec>
}
