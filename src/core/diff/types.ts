import type {
  ComfyGenParams,
  PromptClientId,
  PromptDocument,
  PromptTokenItem,
  SyntaxOptions,
  ZoneId,
} from '../types'

export const WORKSPACE_BACKUP_SCHEMA_VERSION = 1 as const

export type PromptPresetKind = 'prompt_fragment' | 'full_recipe'

/**
 * Auto-persisted working draft representing the live workspace state.
 */
export interface WorkspaceDraft<TZoneId extends string = ZoneId> {
  schemaVersion: typeof WORKSPACE_BACKUP_SCHEMA_VERSION
  profileId: string
  clientId?: PromptClientId
  doc: PromptDocument<TZoneId>
  syntaxOptions: SyntaxOptions
  params: ComfyGenParams
  updatedAt: number
}

/**
 * Immutable point-in-time snapshot of prompt zones, syntax options, and generation parameters.
 */
export interface WorkspaceSnapshot<TZoneId extends string = ZoneId> {
  id: string
  name: string
  note?: string
  createdAt: number
  profileId: string
  clientId?: PromptClientId
  doc: PromptDocument<TZoneId>
  syntaxOptions: SyntaxOptions
  params: ComfyGenParams
}

/**
 * Reusable user preset:
 * - `prompt_fragment`: pure prompt tokens (either selected zones or full document) without touching ComfyGenParams
 * - `full_recipe`: full prompt + syntax options + bound ComfyGenParams
 */
export interface PromptPreset<TZoneId extends string = ZoneId> {
  id: string
  name: string
  kind: PromptPresetKind
  description?: string
  tags?: string[]
  createdAt: number
  updatedAt: number
  profileId: string
  doc: PromptDocument<TZoneId>
  /** Optional subset of zones included in a `prompt_fragment` preset. */
  includedZones?: TZoneId[]
  syntaxOptions?: SyntaxOptions
  params?: ComfyGenParams
}

export type WorkspaceExportType = 'full_workspace' | 'preset' | 'snapshot'

/**
 * Versioned JSON interchange payload for full workspace backup or single-item import/export.
 */
export interface WorkspaceBackupPayload<TZoneId extends string = ZoneId> {
  app: 'PromptCraft Studio'
  exportType: WorkspaceExportType
  schemaVersion: typeof WORKSPACE_BACKUP_SCHEMA_VERSION
  exportedAt: number
  profileId: string
  draft?: WorkspaceDraft<TZoneId>
  presets?: PromptPreset<TZoneId>[]
  snapshots?: WorkspaceSnapshot<TZoneId>[]
  preset?: PromptPreset<TZoneId>
  snapshot?: WorkspaceSnapshot<TZoneId>
}

export type TokenDiffStatus = 'added' | 'removed' | 'modified' | 'unchanged'

export interface TokenDiffEntry {
  key: string
  status: TokenDiffStatus
  kind: PromptTokenItem['kind']
  /** Canonical human-readable label (e.g. tag text, `<lora:...>`, `{a|b}`, `BREAK`). */
  label: string
  zh?: string
  tokenA?: PromptTokenItem
  tokenB?: PromptTokenItem
  indexA?: number
  indexB?: number
  weightA?: number
  weightB?: number
  weightDelta?: number
  weightChanged: boolean
  mutedA?: boolean
  mutedB?: boolean
  mutedChanged: boolean
  orderChanged: boolean
  detailChanges: string[]
}

export interface ZoneDiffResult<TZoneId extends string = ZoneId> {
  zoneId: TZoneId
  zoneLabel: string
  trackMutedA: boolean
  trackMutedB: boolean
  trackMutedChanged: boolean
  tokens: TokenDiffEntry[]
  addedCount: number
  removedCount: number
  modifiedCount: number
  unchangedCount: number
  hasChanges: boolean
}

export interface ZoneOrderDiff<TZoneId extends string = ZoneId> {
  changed: boolean
  orderA: TZoneId[]
  orderB: TZoneId[]
  movedZones: Array<{
    zoneId: TZoneId
    zoneLabel: string
    indexA: number
    indexB: number
  }>
}

export interface SyntaxFieldDiff {
  key: keyof SyntaxOptions
  label: string
  valueA: unknown
  valueB: unknown
  changed: boolean
}

export interface ParamFieldDiff {
  key: keyof ComfyGenParams
  label: string
  valueA: string | number | undefined
  valueB: string | number | undefined
  numericDelta?: number
  changed: boolean
}

export interface SnapshotDiffSummary {
  isIdentical: boolean
  totalChanges: number
  addedTokens: number
  removedTokens: number
  modifiedTokens: number
  zoneMuteChanges: number
  zoneOrderChanged: boolean
  syntaxChanges: number
  paramChanges: number
}

export interface SnapshotDiffReport<TZoneId extends string = ZoneId> {
  snapshotAId: string
  snapshotBId: string
  snapshotAName: string
  snapshotBName: string
  zoneOrderDiff: ZoneOrderDiff<TZoneId>
  zoneDiffs: ZoneDiffResult<TZoneId>[]
  syntaxDiffs: SyntaxFieldDiff[]
  paramDiffs: ParamFieldDiff[]
  compiled: {
    positiveA: string
    positiveB: string
    positiveChanged: boolean
    negativeA: string
    negativeB: string
    negativeChanged: boolean
  }
  summary: SnapshotDiffSummary
}
