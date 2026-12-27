import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  ILLUSTRIOUS_ZONE_IDS,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  createEmptyPromptDocument,
  normalizeComfyGenParams,
  type ComfyGenParams,
  type PromptDocument,
  type PromptPreset,
  type PromptPresetKind,
  type PromptTokenItem,
  type SyntaxOptions,
  type WorkspaceBackupPayload,
  type WorkspaceDraft,
  type WorkspaceSnapshot,
  type ZoneId,
} from '@/core'
import { createId } from '@/utils/id'
import { clonePlain } from './indexedDb'

const VALID_ZONE_SET = new Set<string>(ILLUSTRIOUS_ZONE_IDS)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeToken(raw: unknown): PromptTokenItem | null {
  if (!isRecord(raw)) return null
  const kind = raw.kind
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : createId('tok')
  const muted = Boolean(raw.muted)

  if (kind === 'tag') {
    if (typeof raw.raw !== 'string' || !raw.raw.trim()) return null
    const weight =
      typeof raw.weight === 'number' && Number.isFinite(raw.weight) ? raw.weight : 1.0
    return {
      id,
      kind: 'tag',
      raw: raw.raw,
      zh: typeof raw.zh === 'string' ? raw.zh : undefined,
      weight,
      muted,
      catalogId: typeof raw.catalogId === 'string' ? raw.catalogId : undefined,
    }
  }

  if (kind === 'dynamic') {
    if (!Array.isArray(raw.options)) return null
    const options = raw.options
      .filter((o): o is Record<string, unknown> => isRecord(o) && typeof o.raw === 'string')
      .map((o) => ({
        id: typeof o.id === 'string' && o.id.trim() ? o.id : createId('opt'),
        raw: o.raw as string,
        zh: typeof o.zh === 'string' ? o.zh : undefined,
        muted: Boolean(o.muted),
      }))
    const weight =
      typeof raw.weight === 'number' && Number.isFinite(raw.weight) ? raw.weight : 1.0
    return {
      id,
      kind: 'dynamic',
      options,
      weight,
      muted,
    }
  }

  if (kind === 'break') {
    return { id, kind: 'break', muted }
  }

  if (kind === 'lora') {
    if (typeof raw.name !== 'string') return null
    const weight =
      typeof raw.weight === 'number' && Number.isFinite(raw.weight) ? raw.weight : 0.8
    return {
      id,
      kind: 'lora',
      name: raw.name,
      weight,
      muted,
    }
  }

  return null
}

/**
 * Validates and normalizes an untrusted `PromptDocument` into a clean Illustrious document.
 */
export function sanitizePromptDocument(input: unknown): PromptDocument<ZoneId> | null {
  if (!isRecord(input) || !isRecord(input.tracks)) return null

  const base = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
  base.profileId =
    typeof input.profileId === 'string' && input.profileId.trim()
      ? input.profileId
      : ILLUSTRIOUS_COMFYUI_PROFILE.id

  // Validate zoneOrder: preserve valid zones in order, append any missing standard zones
  const seen = new Set<ZoneId>()
  const nextOrder: ZoneId[] = []
  if (Array.isArray(input.zoneOrder)) {
    for (const z of input.zoneOrder) {
      if (typeof z === 'string' && VALID_ZONE_SET.has(z) && !seen.has(z as ZoneId)) {
        seen.add(z as ZoneId)
        nextOrder.push(z as ZoneId)
      }
    }
  }
  for (const stdZone of ILLUSTRIOUS_ZONE_IDS) {
    if (!seen.has(stdZone)) {
      seen.add(stdZone)
      nextOrder.push(stdZone)
    }
  }
  base.zoneOrder = nextOrder

  for (const zoneId of ILLUSTRIOUS_ZONE_IDS) {
    const rawTrack = input.tracks[zoneId]
    if (!isRecord(rawTrack)) continue
    const rawItems = Array.isArray(rawTrack.items) ? rawTrack.items : []
    const items: PromptTokenItem[] = []
    for (const rawItem of rawItems) {
      const sanitized = sanitizeToken(rawItem)
      if (sanitized) items.push(sanitized)
    }
    base.tracks[zoneId] = {
      zoneId,
      items,
      muted: Boolean(rawTrack.muted),
      collapsed: Boolean(rawTrack.collapsed),
    }
  }

  return base
}

export function sanitizeSyntaxOptions(input: unknown): SyntaxOptions {
  if (!isRecord(input)) {
    return { ...DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS }
  }
  return {
    formatMode: input.formatMode === 'underscore' ? 'underscore' : 'space',
    escapeParentheses:
      typeof input.escapeParentheses === 'boolean'
        ? input.escapeParentheses
        : DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.escapeParentheses,
    enableBreak:
      typeof input.enableBreak === 'boolean'
        ? input.enableBreak
        : DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.enableBreak,
    enableLora:
      typeof input.enableLora === 'boolean'
        ? input.enableLora
        : DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.enableLora,
    simplifySingleDynamicOption:
      typeof input.simplifySingleDynamicOption === 'boolean'
        ? input.simplifySingleDynamicOption
        : DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.simplifySingleDynamicOption,
    separator:
      typeof input.separator === 'string'
        ? input.separator
        : DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS.separator,
    preserveUnderscoreWhitelist: Array.isArray(input.preserveUnderscoreWhitelist)
      ? input.preserveUnderscoreWhitelist.filter(
          (item): item is string => typeof item === 'string',
        )
      : undefined,
  }
}

export function sanitizeComfyParams(input: unknown): ComfyGenParams {
  if (!isRecord(input)) {
    return { ...ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams }
  }
  return normalizeComfyGenParams(
    input as Partial<ComfyGenParams>,
    ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec,
  )
}

function sanitizeDraft(input: unknown): WorkspaceDraft<ZoneId> | null {
  if (!isRecord(input)) return null
  const doc = sanitizePromptDocument(input.doc)
  if (!doc) return null
  return {
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    profileId:
      typeof input.profileId === 'string' && input.profileId.trim()
        ? input.profileId
        : ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    syntaxOptions: sanitizeSyntaxOptions(input.syntaxOptions),
    params: sanitizeComfyParams(input.params),
    updatedAt:
      typeof input.updatedAt === 'number' && Number.isFinite(input.updatedAt)
        ? input.updatedAt
        : Date.now(),
  }
}

function sanitizeSnapshot(input: unknown): WorkspaceSnapshot<ZoneId> | null {
  if (!isRecord(input)) return null
  const doc = sanitizePromptDocument(input.doc)
  if (!doc) return null
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim()
      : '未命名快照'
  return {
    id: typeof input.id === 'string' && input.id.trim() ? input.id : createId('snap'),
    name,
    note: typeof input.note === 'string' ? input.note : undefined,
    createdAt:
      typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
        ? input.createdAt
        : Date.now(),
    profileId:
      typeof input.profileId === 'string' && input.profileId.trim()
        ? input.profileId
        : ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    syntaxOptions: sanitizeSyntaxOptions(input.syntaxOptions),
    params: sanitizeComfyParams(input.params),
  }
}

function sanitizePreset(input: unknown): PromptPreset<ZoneId> | null {
  if (!isRecord(input)) return null
  const doc = sanitizePromptDocument(input.doc)
  if (!doc) return null
  const kind: PromptPresetKind =
    input.kind === 'full_recipe' ? 'full_recipe' : 'prompt_fragment'
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim()
      : '未命名预设'

  const includedZones = Array.isArray(input.includedZones)
    ? input.includedZones.filter(
        (z): z is ZoneId => typeof z === 'string' && VALID_ZONE_SET.has(z),
      )
    : undefined

  const now = Date.now()
  return {
    id: typeof input.id === 'string' && input.id.trim() ? input.id : createId('preset'),
    name,
    kind,
    description: typeof input.description === 'string' ? input.description : undefined,
    tags: Array.isArray(input.tags)
      ? input.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : undefined,
    createdAt:
      typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
        ? input.createdAt
        : now,
    updatedAt:
      typeof input.updatedAt === 'number' && Number.isFinite(input.updatedAt)
        ? input.updatedAt
        : now,
    profileId:
      typeof input.profileId === 'string' && input.profileId.trim()
        ? input.profileId
        : ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    includedZones:
      includedZones && includedZones.length > 0 ? includedZones : undefined,
    syntaxOptions:
      input.syntaxOptions !== undefined
        ? sanitizeSyntaxOptions(input.syntaxOptions)
        : undefined,
    params:
      kind === 'full_recipe' || input.params !== undefined
        ? sanitizeComfyParams(input.params)
        : undefined,
  }
}

export function createFullWorkspaceBackup(
  draft: WorkspaceDraft<ZoneId>,
  presets: PromptPreset<ZoneId>[],
  snapshots: WorkspaceSnapshot<ZoneId>[],
): WorkspaceBackupPayload<ZoneId> {
  return clonePlain({
    app: 'PromptCraft Studio',
    exportType: 'full_workspace',
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    profileId: draft.profileId,
    draft,
    presets,
    snapshots,
  })
}

export function createPresetBackup(
  preset: PromptPreset<ZoneId>,
): WorkspaceBackupPayload<ZoneId> {
  return clonePlain({
    app: 'PromptCraft Studio',
    exportType: 'preset',
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    profileId: preset.profileId,
    preset,
  })
}

export function createSnapshotBackup(
  snapshot: WorkspaceSnapshot<ZoneId>,
): WorkspaceBackupPayload<ZoneId> {
  return clonePlain({
    app: 'PromptCraft Studio',
    exportType: 'snapshot',
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    profileId: snapshot.profileId,
    snapshot,
  })
}

export type BackupParseResult =
  | { ok: true; payload: WorkspaceBackupPayload<ZoneId> }
  | { ok: false; error: string }

/**
 * Parses and strictly validates a PromptCraft Studio JSON backup string
 * (full workspace, single preset, or single snapshot).
 */
export function parseAndValidateBackupJson(jsonText: string): BackupParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(jsonText)
  } catch {
    return { ok: false, error: 'JSON 语法解析失败，请检查文件内容是否完整有效。' }
  }

  if (!isRecord(raw)) {
    return { ok: false, error: '备份文件根节点必须为 JSON 对象。' }
  }

  if (raw.app !== 'PromptCraft Studio') {
    return {
      ok: false,
      error: '文件标识不匹配：缺少 "app": "PromptCraft Studio" 字段。',
    }
  }

  if (raw.schemaVersion !== WORKSPACE_BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `不支持的备份架构版本（收到 ${String(raw.schemaVersion)}，当前仅支持 v${WORKSPACE_BACKUP_SCHEMA_VERSION}）。`,
    }
  }

  const exportType = raw.exportType
  if (
    exportType !== 'full_workspace' &&
    exportType !== 'preset' &&
    exportType !== 'snapshot'
  ) {
    return {
      ok: false,
      error: `未知的导出类型："${String(exportType)}"。`,
    }
  }

  const exportedAt =
    typeof raw.exportedAt === 'number' && Number.isFinite(raw.exportedAt)
      ? raw.exportedAt
      : Date.now()
  const profileId =
    typeof raw.profileId === 'string' && raw.profileId.trim()
      ? raw.profileId
      : ILLUSTRIOUS_COMFYUI_PROFILE.id

  if (exportType === 'preset') {
    const preset = sanitizePreset(raw.preset)
    if (!preset) {
      return { ok: false, error: '单项预设备份缺少有效的 preset 结构或提示词轨道数据。' }
    }
    return {
      ok: true,
      payload: {
        app: 'PromptCraft Studio',
        exportType: 'preset',
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt,
        profileId,
        preset,
      },
    }
  }

  if (exportType === 'snapshot') {
    const snapshot = sanitizeSnapshot(raw.snapshot)
    if (!snapshot) {
      return { ok: false, error: '单项快照备份缺少有效的 snapshot 结构或提示词轨道数据。' }
    }
    return {
      ok: true,
      payload: {
        app: 'PromptCraft Studio',
        exportType: 'snapshot',
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt,
        profileId,
        snapshot,
      },
    }
  }

  // full_workspace
  const draft = raw.draft !== undefined ? sanitizeDraft(raw.draft) : undefined
  if (raw.draft !== undefined && !draft) {
    return { ok: false, error: '全量备份中的工作区草稿（draft）结构无效。' }
  }

  const presets: PromptPreset<ZoneId>[] = []
  if (raw.presets !== undefined) {
    if (!Array.isArray(raw.presets)) {
      return { ok: false, error: '全量备份中的 presets 字段必须为数组。' }
    }
    for (const item of raw.presets) {
      const sanitized = sanitizePreset(item)
      if (!sanitized) {
        return { ok: false, error: '全量备份中包含损坏的预设条目，已中止导入。' }
      }
      presets.push(sanitized)
    }
  }

  const snapshots: WorkspaceSnapshot<ZoneId>[] = []
  if (raw.snapshots !== undefined) {
    if (!Array.isArray(raw.snapshots)) {
      return { ok: false, error: '全量备份中的 snapshots 字段必须为数组。' }
    }
    for (const item of raw.snapshots) {
      const sanitized = sanitizeSnapshot(item)
      if (!sanitized) {
        return { ok: false, error: '全量备份中包含损坏的快照条目，已中止导入。' }
      }
      snapshots.push(sanitized)
    }
  }

  if (!draft && presets.length === 0 && snapshots.length === 0) {
    return { ok: false, error: '该全量备份不包含可恢复的草稿、预设或快照数据。' }
  }

  return {
    ok: true,
    payload: {
      app: 'PromptCraft Studio',
      exportType: 'full_workspace',
      schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
      exportedAt,
      profileId,
      draft: draft ?? undefined,
      presets,
      snapshots,
    },
  }
}

export function downloadJsonFile(filename: string, payload: unknown): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const text = JSON.stringify(payload, null, 2)
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'))
    reader.readAsText(file, 'utf-8')
  })
}
