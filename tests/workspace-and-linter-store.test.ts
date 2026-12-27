import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEditorStore } from '@/stores/editor'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'
import { createWorkspaceStorage } from '@/utils/storage'

describe('Phase 4 Stores — Linter deduplication, Presets, Snapshots, Rollback & Persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('detects cross-zone duplicates & polarity conflicts via lintReport and resolves them with one-click actions', () => {
    const editor = useEditorStore()

    // Cross-zone positive duplicate: "cinematic_lighting" in quality and scene_lighting
    editor.addTagToken('quality', { raw: 'cinematic_lighting', weight: 1.1 })
    editor.addTagToken('scene_lighting', { raw: 'cinematic lighting', weight: 1.0 })
    // Positive vs Negative conflict: "monochrome"
    editor.addTagToken('artist_style', { raw: 'monochrome' })
    const negTok = editor.addTagToken('negative', { raw: 'monochrome' })!

    const reportBefore = editor.lintReport
    expect(
      reportBefore.issues.some(
        (i) => i.code === 'duplicate_tag' && i.subject === 'cinematic_lighting',
      ),
    ).toBe(true)
    expect(
      reportBefore.issues.some(
        (i) => i.code === 'polarity_conflict' && i.subject === 'monochrome',
      ),
    ).toBe(true)

    // Focus expands collapsed zone and sets highlightedLocation
    editor.toggleZoneCollapse('scene_lighting')
    expect(editor.doc.tracks.scene_lighting.collapsed).toBe(true)
    editor.focusTokenLocation('scene_lighting', editor.doc.tracks.scene_lighting.items[0]!.id)
    expect(editor.doc.tracks.scene_lighting.collapsed).toBe(false)
    expect(editor.highlightedLocation?.zoneId).toBe('scene_lighting')

    // One-click deduplicate keeps first occurrence (in quality) and removes second (in scene_lighting)
    const removed = editor.deduplicateAllTags()
    expect(removed).toBe(1)
    expect(editor.doc.tracks.quality.items).toHaveLength(1)
    expect(editor.doc.tracks.scene_lighting.items).toHaveLength(0)

    // Quick mute on negative token resolves polarity_conflict immediately
    editor.toggleTokenMute('negative', negTok.id)
    expect(
      editor.lintReport.issues.some((i) => i.code === 'polarity_conflict'),
    ).toBe(false)
  })

  it('saves and applies prompt_fragment and full_recipe presets properly (replace & append)', async () => {
    const adapter = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })
    const editor = useEditorStore()
    const params = useParamsStore()
    const workspace = useWorkspaceStore()
    await workspace.hydrateFromStorage(adapter)

    editor.addTagToken('quality', { raw: 'masterpiece' })
    editor.addTagToken('scene_lighting', { raw: 'golden_hour', weight: 1.15 })
    params.setResolution(1024, 1024)
    params.updateParam('steps', 34)
    params.updateParam('cfg', 6.5)

    // 1. Save pure prompt fragment (only scene_lighting)
    const fragment = await workspace.saveCurrentAsPreset({
      name: '落日光影',
      kind: 'prompt_fragment',
      includedZones: ['scene_lighting'],
    })
    expect(fragment.kind).toBe('prompt_fragment')
    expect(fragment.params).toBeUndefined()
    expect(fragment.doc.tracks.quality.items).toHaveLength(0)
    expect(fragment.doc.tracks.scene_lighting.items).toHaveLength(1)

    // 2. Save full recipe (binds ComfyGenParams)
    const recipe = await workspace.saveCurrentAsPreset({
      name: '1024 厚涂完整方案',
      kind: 'full_recipe',
    })
    expect(recipe.kind).toBe('full_recipe')
    expect(recipe.params?.width).toBe(1024)
    expect(recipe.params?.steps).toBe(34)

    // Mutate current workspace
    editor.clearDocument()
    editor.addTagToken('appearance', { raw: 'long_hair' })
    params.resetToDefaults()
    expect(params.params.width).toBe(832)

    // Apply prompt_fragment in append mode -> keeps long_hair, adds golden_hour, leaves params untouched
    const appendRes = workspace.applyPreset(fragment.id, 'append')
    expect(appendRes.ok).toBe(true)
    expect(appendRes.appliedTokens).toBe(1)
    expect(appendRes.appliedParams).toBe(false)
    expect(editor.doc.tracks.appearance.items).toHaveLength(1)
    expect(editor.doc.tracks.scene_lighting.items).toHaveLength(1)
    expect(params.params.width).toBe(832)

    // Apply full_recipe in replace mode -> restores prompt AND ComfyGenParams
    const replaceRes = workspace.applyPreset(recipe.id, 'replace')
    expect(replaceRes.ok).toBe(true)
    expect(replaceRes.appliedParams).toBe(true)
    expect(editor.doc.tracks.quality.items).toHaveLength(1)
    expect(editor.doc.tracks.appearance.items).toHaveLength(0)
    expect(params.params.width).toBe(1024)
    expect(params.params.steps).toBe(34)
  })

  it('captures snapshots, computes live A/B diff, rolls back cleanly, and restores across reloads', async () => {
    const sharedStorage = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })

    const editor = useEditorStore()
    const params = useParamsStore()
    const workspace = useWorkspaceStore()
    await workspace.hydrateFromStorage(sharedStorage)

    // Capture Snapshot 1
    editor.addTagToken('quality', { raw: 'masterpiece', weight: 1.0 })
    params.updateParam('cfg', 5.5)
    const snap1 = await workspace.createSnapshot('v1 基线', '初始草图')

    // Modify prompt & params -> Capture Snapshot 2
    editor.stepTokenWeight('quality', editor.doc.tracks.quality.items[0]!.id, 3) // 1.15
    editor.addTagToken('appearance', { raw: 'silver_hair' })
    params.updateParam('cfg', 6.5)
    const snap2 = await workspace.createSnapshot('v2 提权', '加银发与 CFG')

    // Active diff auto-selects A = snap1, B = snap2
    expect(workspace.selectedDiffAId).toBe(snap1.id)
    expect(workspace.selectedDiffBId).toBe(snap2.id)
    expect(workspace.activeDiffReport?.summary.addedTokens).toBe(1)
    expect(workspace.activeDiffReport?.summary.modifiedTokens).toBe(1)
    expect(workspace.activeDiffReport?.summary.paramChanges).toBe(1)

    // Rollback to v1
    expect(workspace.rollbackToSnapshot(snap1.id)).toBe(true)
    expect(editor.doc.tracks.appearance.items).toHaveLength(0)
    expect(params.params.cfg).toBe(5.5)

    // Persist draft and simulate full page reload with fresh Pinia instance
    await workspace.saveDraftNow()
    setActivePinia(createPinia())

    const reloadedEditor = useEditorStore()
    const reloadedParams = useParamsStore()
    const reloadedWorkspace = useWorkspaceStore()
    await reloadedWorkspace.hydrateFromStorage(sharedStorage)

    expect(reloadedEditor.doc.tracks.quality.items[0]?.kind).toBe('tag')
    expect(reloadedParams.params.cfg).toBe(5.5)
    expect(reloadedWorkspace.snapshots).toHaveLength(2)

    // Export full backup JSON and import into a completely fresh empty storage
    const backupJson = reloadedWorkspace.exportFullWorkspaceJson()
    const freshStorage = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })
    setActivePinia(createPinia())
    const cleanWorkspace = useWorkspaceStore()
    await cleanWorkspace.hydrateFromStorage(freshStorage)
    expect(cleanWorkspace.snapshots).toHaveLength(0)

    const importRes = await cleanWorkspace.importBackupJson(backupJson, {
      mergeStrategy: 'replace',
    })
    expect(importRes.ok).toBe(true)
    expect(importRes.restoredDraft).toBe(true)
    expect(importRes.importedSnapshots).toBe(2)
    expect(cleanWorkspace.snapshots).toHaveLength(2)
  })
})
