import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  createEmptyPromptDocument,
  diffSnapshots,
  type PromptDocument,
  type PromptPreset,
  type PromptPresetKind,
  type SnapshotDiffReport,
  type WorkspaceDraft,
  type WorkspaceSnapshot,
  type ZoneId,
} from '@/core'
import { createId } from '@/utils/id'
import {
  clonePlain,
  createFullWorkspaceBackup,
  createPresetBackup,
  createSnapshotBackup,
  defaultWorkspaceStorage,
  parseAndValidateBackupJson,
  type StorageBackend,
  type WorkspaceStorageAdapter,
} from '@/utils/storage'
import { useEditorStore } from './editor'
import { useParamsStore } from './params'

export interface CreatePresetInput {
  name: string
  kind: PromptPresetKind
  description?: string
  tags?: string[]
  includedZones?: ZoneId[]
}

export interface ImportBackupOutcome {
  ok: boolean
  message: string
  importedPresets: number
  importedSnapshots: number
  restoredDraft: boolean
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const editorStore = useEditorStore()
  const paramsStore = useParamsStore()

  let storage: WorkspaceStorageAdapter = defaultWorkspaceStorage

  const hydrated = ref(false)
  const hydrating = ref(false)
  const storageBackend = ref<StorageBackend>('memory')
  const lastSavedAt = ref<number | null>(null)
  const persistenceError = ref<string | null>(null)

  const presets = ref<PromptPreset<ZoneId>[]>([])
  const snapshots = ref<WorkspaceSnapshot<ZoneId>[]>([])

  const selectedDiffAId = ref<string | null>(null)
  const selectedDiffBId = ref<string | null>(null)

  let autoSaveStopHandle: (() => void) | null = null
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null
  let suppressAutoSave = false

  // ---------------------------------------------------------------------------
  // Derived A/B Diff views
  // ---------------------------------------------------------------------------
  const snapshotA = computed<WorkspaceSnapshot<ZoneId> | null>(
    () => snapshots.value.find((s) => s.id === selectedDiffAId.value) ?? null,
  )

  const snapshotB = computed<WorkspaceSnapshot<ZoneId> | null>(
    () => snapshots.value.find((s) => s.id === selectedDiffBId.value) ?? null,
  )

  const activeDiffReport = computed<SnapshotDiffReport<ZoneId> | null>(() => {
    if (!snapshotA.value || !snapshotB.value) return null
    return diffSnapshots(
      snapshotA.value,
      snapshotB.value,
      ILLUSTRIOUS_COMFYUI_PROFILE,
    )
  })

  // ---------------------------------------------------------------------------
  // Storage adapter & auto-persistence
  // ---------------------------------------------------------------------------
  function setStorageAdapter(customAdapter: WorkspaceStorageAdapter): void {
    storage = customAdapter
  }

  function buildCurrentDraft(): WorkspaceDraft<ZoneId> {
    return clonePlain({
      schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
      profileId: editorStore.profile.id,
      doc: editorStore.doc,
      syntaxOptions: editorStore.syntaxOptions,
      params: paramsStore.params,
      updatedAt: Date.now(),
    })
  }

  async function saveDraftNow(): Promise<void> {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer)
      autoSaveTimer = null
    }
    try {
      const draft = buildCurrentDraft()
      await storage.saveDraft(draft)
      lastSavedAt.value = draft.updatedAt
      persistenceError.value = null
    } catch (err) {
      persistenceError.value =
        err instanceof Error ? err.message : '自动保存工作区草稿失败'
    }
  }

  function syncDefaultDiffSelection(): void {
    const validIds = new Set(snapshots.value.map((s) => s.id))
    if (selectedDiffAId.value && !validIds.has(selectedDiffAId.value)) {
      selectedDiffAId.value = null
    }
    if (selectedDiffBId.value && !validIds.has(selectedDiffBId.value)) {
      selectedDiffBId.value = null
    }

    if (snapshots.value.length >= 2) {
      if (!selectedDiffBId.value) {
        selectedDiffBId.value = snapshots.value[0]!.id
      }
      if (!selectedDiffAId.value || selectedDiffAId.value === selectedDiffBId.value) {
        const other = snapshots.value.find((s) => s.id !== selectedDiffBId.value)
        selectedDiffAId.value = other?.id ?? snapshots.value[1]!.id
      }
    } else if (snapshots.value.length === 1) {
      selectedDiffBId.value = snapshots.value[0]!.id
      selectedDiffAId.value = snapshots.value[0]!.id
    }
  }

  async function hydrateFromStorage(
    customAdapter?: WorkspaceStorageAdapter,
  ): Promise<void> {
    if (customAdapter) {
      storage = customAdapter
    }
    if (hydrating.value) return
    hydrating.value = true
    persistenceError.value = null

    try {
      const backend = await storage.init()
      storageBackend.value = backend

      const [draft, storedPresets, storedSnapshots] = await Promise.all([
        storage.loadDraft(),
        storage.listPresets(),
        storage.listSnapshots(),
      ])

      presets.value = storedPresets
      snapshots.value = storedSnapshots

      if (draft) {
        suppressAutoSave = true
        editorStore.replaceWorkspaceDocument(draft.doc, draft.syntaxOptions)
        paramsStore.setParams(draft.params)
        lastSavedAt.value = draft.updatedAt
        suppressAutoSave = false
      }

      syncDefaultDiffSelection()
      hydrated.value = true
    } catch (err) {
      persistenceError.value =
        err instanceof Error ? err.message : '本地持久化恢复失败'
      hydrated.value = true
    } finally {
      hydrating.value = false
      suppressAutoSave = false
    }
  }

  function enableAutoSave(debounceMs = 300): void {
    if (autoSaveStopHandle) return
    autoSaveStopHandle = watch(
      [() => editorStore.doc, () => editorStore.syntaxOptions, () => paramsStore.params],
      () => {
        if (suppressAutoSave) return
        if (autoSaveTimer) clearTimeout(autoSaveTimer)
        autoSaveTimer = setTimeout(() => {
          void saveDraftNow()
        }, debounceMs)
      },
      { deep: true },
    )
  }

  function disableAutoSave(): void {
    if (autoSaveStopHandle) {
      autoSaveStopHandle()
      autoSaveStopHandle = null
    }
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer)
      autoSaveTimer = null
    }
  }

  // ---------------------------------------------------------------------------
  // Preset Library CRUD & Apply
  // ---------------------------------------------------------------------------
  async function saveCurrentAsPreset(
    input: CreatePresetInput,
  ): Promise<PromptPreset<ZoneId>> {
    const now = Date.now()
    const cleanName = input.name.trim() || `未命名预设 ${presets.value.length + 1}`

    let presetDoc: PromptDocument<ZoneId>
    let includedZones: ZoneId[] | undefined

    if (
      input.kind === 'prompt_fragment' &&
      input.includedZones &&
      input.includedZones.length > 0
    ) {
      includedZones = [...input.includedZones]
      presetDoc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
      presetDoc.zoneOrder = [...editorStore.doc.zoneOrder]
      const zoneSet = new Set<ZoneId>(includedZones)
      for (const z of ILLUSTRIOUS_COMFYUI_PROFILE.defaultZoneOrder) {
        if (zoneSet.has(z)) {
          presetDoc.tracks[z] = clonePlain(editorStore.doc.tracks[z])
        }
      }
    } else {
      presetDoc = clonePlain(editorStore.doc)
    }

    const preset: PromptPreset<ZoneId> = {
      id: createId('preset'),
      name: cleanName,
      kind: input.kind,
      description: input.description?.trim() || undefined,
      tags:
        input.tags && input.tags.length > 0
          ? input.tags.map((t) => t.trim()).filter(Boolean)
          : undefined,
      createdAt: now,
      updatedAt: now,
      profileId: editorStore.profile.id,
      doc: presetDoc,
      includedZones,
      syntaxOptions:
        input.kind === 'full_recipe'
          ? clonePlain(editorStore.syntaxOptions)
          : undefined,
      params:
        input.kind === 'full_recipe' ? clonePlain(paramsStore.params) : undefined,
    }

    presets.value = [preset, ...presets.value]
    await storage.putPreset(preset)
    return preset
  }

  function applyPreset(
    presetId: string,
    mode: 'replace' | 'append' = 'replace',
    options?: { applyParams?: boolean },
  ): { ok: boolean; appliedTokens: number; appliedParams: boolean } {
    const preset = presets.value.find((p) => p.id === presetId)
    if (!preset) {
      return { ok: false, appliedTokens: 0, appliedParams: false }
    }

    const { appliedTokens } = editorStore.applyPresetDocument(
      preset.doc,
      mode,
      preset.includedZones,
    )

    if (mode === 'replace' && preset.syntaxOptions) {
      editorStore.syntaxOptions = clonePlain(preset.syntaxOptions)
    }

    let appliedParams = false
    const shouldApplyParams =
      options?.applyParams ??
      (preset.kind === 'full_recipe' && Boolean(preset.params))

    if (shouldApplyParams && preset.params) {
      paramsStore.setParams(clonePlain(preset.params))
      appliedParams = true
    }

    void saveDraftNow()
    return { ok: true, appliedTokens, appliedParams }
  }

  async function updatePresetMeta(
    presetId: string,
    patch: { name?: string; description?: string },
  ): Promise<boolean> {
    const target = presets.value.find((p) => p.id === presetId)
    if (!target) return false
    if (patch.name !== undefined && patch.name.trim()) {
      target.name = patch.name.trim()
    }
    if (patch.description !== undefined) {
      target.description = patch.description.trim() || undefined
    }
    target.updatedAt = Date.now()
    await storage.putPreset(target)
    return true
  }

  async function deletePreset(presetId: string): Promise<boolean> {
    const idx = presets.value.findIndex((p) => p.id === presetId)
    if (idx === -1) return false
    presets.value.splice(idx, 1)
    await storage.deletePreset(presetId)
    return true
  }

  // ---------------------------------------------------------------------------
  // Snapshot Management, A/B Selection & Rollback
  // ---------------------------------------------------------------------------
  async function createSnapshot(
    name?: string,
    note?: string,
  ): Promise<WorkspaceSnapshot<ZoneId>> {
    const now = Date.now()
    const defaultLabel = `快照 #${snapshots.value.length + 1}`
    const snapshot: WorkspaceSnapshot<ZoneId> = {
      id: createId('snap'),
      name: name?.trim() || defaultLabel,
      note: note?.trim() || undefined,
      createdAt: now,
      profileId: editorStore.profile.id,
      doc: clonePlain(editorStore.doc),
      syntaxOptions: clonePlain(editorStore.syntaxOptions),
      params: clonePlain(paramsStore.params),
    }

    const previousNewestId = snapshots.value[0]?.id ?? null
    snapshots.value = [snapshot, ...snapshots.value]
    await storage.putSnapshot(snapshot)

    // Automatically compare previous newest (A) vs newly captured snapshot (B)
    if (previousNewestId) {
      selectedDiffAId.value = previousNewestId
      selectedDiffBId.value = snapshot.id
    } else {
      selectedDiffAId.value = snapshot.id
      selectedDiffBId.value = snapshot.id
    }

    return snapshot
  }

  async function updateSnapshotMeta(
    snapshotId: string,
    patch: { name?: string; note?: string },
  ): Promise<boolean> {
    const target = snapshots.value.find((s) => s.id === snapshotId)
    if (!target) return false
    if (patch.name !== undefined && patch.name.trim()) {
      target.name = patch.name.trim()
    }
    if (patch.note !== undefined) {
      target.note = patch.note.trim() || undefined
    }
    await storage.putSnapshot(target)
    return true
  }

  async function deleteSnapshot(snapshotId: string): Promise<boolean> {
    const idx = snapshots.value.findIndex((s) => s.id === snapshotId)
    if (idx === -1) return false
    snapshots.value.splice(idx, 1)
    await storage.deleteSnapshot(snapshotId)
    syncDefaultDiffSelection()
    return true
  }

  function rollbackToSnapshot(snapshotId: string): boolean {
    const target = snapshots.value.find((s) => s.id === snapshotId)
    if (!target) return false
    editorStore.replaceWorkspaceDocument(target.doc, target.syntaxOptions)
    paramsStore.setParams(clonePlain(target.params))
    void saveDraftNow()
    return true
  }

  function setDiffA(snapshotId: string): void {
    selectedDiffAId.value = snapshotId
  }

  function setDiffB(snapshotId: string): void {
    selectedDiffBId.value = snapshotId
  }

  function swapDiffPair(): void {
    const prevA = selectedDiffAId.value
    selectedDiffAId.value = selectedDiffBId.value
    selectedDiffBId.value = prevA
  }

  // ---------------------------------------------------------------------------
  // JSON Export & Import (Full Workspace + Single Preset / Snapshot)
  // ---------------------------------------------------------------------------
  function exportFullWorkspacePayload() {
    return createFullWorkspaceBackup(
      buildCurrentDraft(),
      presets.value,
      snapshots.value,
    )
  }

  function exportFullWorkspaceJson(): string {
    return JSON.stringify(exportFullWorkspacePayload(), null, 2)
  }

  function exportPresetPayload(presetId: string) {
    const preset = presets.value.find((p) => p.id === presetId)
    if (!preset) return null
    return createPresetBackup(preset)
  }

  function exportPresetJson(presetId: string): string | null {
    const payload = exportPresetPayload(presetId)
    return payload ? JSON.stringify(payload, null, 2) : null
  }

  function exportSnapshotPayload(snapshotId: string) {
    const snapshot = snapshots.value.find((s) => s.id === snapshotId)
    if (!snapshot) return null
    return createSnapshotBackup(snapshot)
  }

  function exportSnapshotJson(snapshotId: string): string | null {
    const payload = exportSnapshotPayload(snapshotId)
    return payload ? JSON.stringify(payload, null, 2) : null
  }

  async function importBackupJson(
    jsonText: string,
    options?: { mergeStrategy?: 'merge' | 'replace' },
  ): Promise<ImportBackupOutcome> {
    const parsed = parseAndValidateBackupJson(jsonText)
    if (!parsed.ok) {
      return {
        ok: false,
        message: parsed.error,
        importedPresets: 0,
        importedSnapshots: 0,
        restoredDraft: false,
      }
    }

    const { payload } = parsed
    const strategy = options?.mergeStrategy ?? 'merge'

    if (payload.exportType === 'preset' && payload.preset) {
      const incoming = clonePlain(payload.preset)
      const exists = presets.value.some((p) => p.id === incoming.id)
      if (exists) {
        incoming.id = createId('preset')
      }
      incoming.updatedAt = Date.now()
      presets.value = [incoming, ...presets.value]
      await storage.putPreset(incoming)
      return {
        ok: true,
        message: `已成功导入预设「${incoming.name}」`,
        importedPresets: 1,
        importedSnapshots: 0,
        restoredDraft: false,
      }
    }

    if (payload.exportType === 'snapshot' && payload.snapshot) {
      const incoming = clonePlain(payload.snapshot)
      const exists = snapshots.value.some((s) => s.id === incoming.id)
      if (exists) {
        incoming.id = createId('snap')
      }
      snapshots.value = [incoming, ...snapshots.value]
      await storage.putSnapshot(incoming)
      syncDefaultDiffSelection()
      return {
        ok: true,
        message: `已成功导入快照「${incoming.name}」`,
        importedPresets: 0,
        importedSnapshots: 1,
        restoredDraft: false,
      }
    }

    // full_workspace
    let importedPresets = 0
    let importedSnapshots = 0
    let restoredDraft = false

    const incomingPresets = payload.presets ?? []
    const incomingSnapshots = payload.snapshots ?? []

    if (strategy === 'replace') {
      presets.value = clonePlain(incomingPresets).sort(
        (a, b) => b.updatedAt - a.updatedAt,
      )
      snapshots.value = clonePlain(incomingSnapshots).sort(
        (a, b) => b.createdAt - a.createdAt,
      )
      importedPresets = presets.value.length
      importedSnapshots = snapshots.value.length
      await Promise.all([
        storage.replaceAllPresets(presets.value),
        storage.replaceAllSnapshots(snapshots.value),
      ])
    } else {
      const existingPresetIds = new Set(presets.value.map((p) => p.id))
      const mergedPresets = [...presets.value]
      for (const p of incomingPresets) {
        const copy = clonePlain(p)
        if (existingPresetIds.has(copy.id)) {
          copy.id = createId('preset')
        }
        existingPresetIds.add(copy.id)
        mergedPresets.push(copy)
        importedPresets += 1
      }
      presets.value = mergedPresets.sort((a, b) => b.updatedAt - a.updatedAt)

      const existingSnapIds = new Set(snapshots.value.map((s) => s.id))
      const mergedSnapshots = [...snapshots.value]
      for (const s of incomingSnapshots) {
        const copy = clonePlain(s)
        if (existingSnapIds.has(copy.id)) {
          copy.id = createId('snap')
        }
        existingSnapIds.add(copy.id)
        mergedSnapshots.push(copy)
        importedSnapshots += 1
      }
      snapshots.value = mergedSnapshots.sort((a, b) => b.createdAt - a.createdAt)

      await Promise.all([
        storage.replaceAllPresets(presets.value),
        storage.replaceAllSnapshots(snapshots.value),
      ])
    }

    if (payload.draft) {
      suppressAutoSave = true
      editorStore.replaceWorkspaceDocument(
        payload.draft.doc,
        payload.draft.syntaxOptions,
      )
      paramsStore.setParams(clonePlain(payload.draft.params))
      suppressAutoSave = false
      await saveDraftNow()
      restoredDraft = true
    }

    syncDefaultDiffSelection()

    const parts: string[] = []
    if (restoredDraft) parts.push('工作区草稿')
    if (importedPresets > 0) parts.push(`${importedPresets} 个预设`)
    if (importedSnapshots > 0) parts.push(`${importedSnapshots} 个快照`)
    return {
      ok: true,
      message: `已导入全量备份（${parts.join('、') || '无新增数据'}）`,
      importedPresets,
      importedSnapshots,
      restoredDraft,
    }
  }

  return {
    hydrated,
    hydrating,
    storageBackend,
    lastSavedAt,
    persistenceError,
    presets,
    snapshots,
    selectedDiffAId,
    selectedDiffBId,
    snapshotA,
    snapshotB,
    activeDiffReport,
    setStorageAdapter,
    hydrateFromStorage,
    enableAutoSave,
    disableAutoSave,
    saveDraftNow,
    saveCurrentAsPreset,
    applyPreset,
    updatePresetMeta,
    deletePreset,
    createSnapshot,
    updateSnapshotMeta,
    deleteSnapshot,
    rollbackToSnapshot,
    setDiffA,
    setDiffB,
    swapDiffPair,
    exportFullWorkspacePayload,
    exportFullWorkspaceJson,
    exportPresetPayload,
    exportPresetJson,
    exportSnapshotPayload,
    exportSnapshotJson,
    importBackupJson,
  }
})
