import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS,
  ILLUSTRIOUS_COMFYUI_PROFILE,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  createEmptyPromptDocument,
  type PromptPreset,
  type WorkspaceDraft,
  type WorkspaceSnapshot,
  type ZoneId,
} from '@/core'
import {
  createFullWorkspaceBackup,
  createPresetBackup,
  createSnapshotBackup,
  createWorkspaceStorage,
  parseAndValidateBackupJson,
} from '@/utils/storage'

function createSampleDraft(): WorkspaceDraft<ZoneId> {
  const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
  doc.tracks.quality.items.push({
    id: 't1',
    kind: 'tag',
    raw: 'masterpiece',
    zh: '杰作',
    weight: 1.1,
    muted: false,
  })
  return {
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    profileId: ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    syntaxOptions: { ...DEFAULT_ILLUSTRIOUS_SYNTAX_OPTIONS },
    params: { ...ILLUSTRIOUS_COMFYUI_PROFILE.paramSpec.defaultParams, steps: 30 },
    updatedAt: 1700000100000,
  }
}

function createSamplePreset(): PromptPreset<ZoneId> {
  const doc = createEmptyPromptDocument(ILLUSTRIOUS_COMFYUI_PROFILE)
  doc.tracks.scene_lighting.items.push({
    id: 'p1',
    kind: 'tag',
    raw: 'golden_hour',
    weight: 1.0,
    muted: false,
  })
  return {
    id: 'preset_test_1',
    name: '黄昏光影片段',
    kind: 'prompt_fragment',
    description: '通用落日氛围词',
    tags: ['光影', '黄昏'],
    createdAt: 1700000200000,
    updatedAt: 1700000200000,
    profileId: ILLUSTRIOUS_COMFYUI_PROFILE.id,
    doc,
    includedZones: ['scene_lighting'],
  }
}

function createSampleSnapshot(): WorkspaceSnapshot<ZoneId> {
  const draft = createSampleDraft()
  return {
    id: 'snap_test_1',
    name: '基线版本',
    note: '初始参数',
    createdAt: 1700000300000,
    profileId: draft.profileId,
    doc: draft.doc,
    syntaxOptions: draft.syntaxOptions,
    params: draft.params,
  }
}

describe('src/utils/storage — fallback persistence & JSON backup validation', () => {
  it('gracefully falls back to memory storage when IndexedDB and localStorage are unavailable', async () => {
    const adapter = createWorkspaceStorage({
      indexedDBFactory: null,
      allowLocalStorageFallback: false,
    })

    const backend = await adapter.init()
    expect(backend).toBe('memory')

    const draft = createSampleDraft()
    await adapter.saveDraft(draft)
    const loadedDraft = await adapter.loadDraft()
    expect(loadedDraft?.params.steps).toBe(30)
    expect(loadedDraft?.doc.tracks.quality.items[0]?.kind).toBe('tag')

    const preset = createSamplePreset()
    await adapter.putPreset(preset)
    expect((await adapter.listPresets()).map((p) => p.id)).toEqual([preset.id])
    await adapter.deletePreset(preset.id)
    expect(await adapter.listPresets()).toEqual([])

    const snap = createSampleSnapshot()
    await adapter.putSnapshot(snap)
    expect((await adapter.listSnapshots()).map((s) => s.id)).toEqual([snap.id])
    await adapter.deleteSnapshot(snap.id)
    expect(await adapter.listSnapshots()).toEqual([])

    await adapter.clearDraft()
    expect(await adapter.loadDraft()).toBeNull()
  })

  it('persists and retrieves draft, presets, and snapshots via IndexedDB when IDBFactory is available', async () => {
    const stores = new Map<string, Map<string, unknown>>()

    const makeRequest = <T>(getValue: () => T): IDBRequest<T> => {
      const req = {} as {
        result: T
        onsuccess: ((this: IDBRequest<T>, ev: Event) => unknown) | null
      }
      queueMicrotask(() => {
        req.result = getValue()
        req.onsuccess?.call(req as unknown as IDBRequest<T>, new Event('success'))
      })
      return req as unknown as IDBRequest<T>
    }

    const fakeDb = {
      objectStoreNames: {
        contains: (name: string) => stores.has(name),
      },
      createObjectStore: (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map())
        return {} as IDBObjectStore
      },
      transaction: (storeName: string) => {
        const tx = {
          oncomplete: null as ((this: IDBTransaction, ev: Event) => unknown) | null,
          objectStore: () => {
            const map = stores.get(storeName) ?? new Map<string, unknown>()
            stores.set(storeName, map)
            return {
              get: (key: string) => makeRequest(() => map.get(key)),
              getAll: () => makeRequest(() => Array.from(map.values())),
              put: (value: unknown, key?: string) => {
                const k = key ?? (value as { id: string }).id
                map.set(k, value)
                return makeRequest(() => k)
              },
              delete: (key: string) => {
                map.delete(key)
                return makeRequest(() => undefined)
              },
              clear: () => {
                map.clear()
                return makeRequest(() => undefined)
              },
            } as unknown as IDBObjectStore
          },
        }
        queueMicrotask(() => {
          tx.oncomplete?.call(tx as unknown as IDBTransaction, new Event('complete'))
        })
        return tx as unknown as IDBTransaction
      },
    } as unknown as IDBDatabase

    const fakeFactory = {
      open: () => {
        const req = {
          result: fakeDb,
          onupgradeneeded: null as
            | ((this: IDBOpenDBRequest, ev: IDBVersionChangeEvent) => unknown)
            | null,
          onsuccess: null as ((this: IDBRequest<IDBDatabase>, ev: Event) => unknown) | null,
        }
        queueMicrotask(() => {
          req.onupgradeneeded?.call(
            req as unknown as IDBOpenDBRequest,
            new Event('upgradeneeded') as IDBVersionChangeEvent,
          )
          req.onsuccess?.call(
            req as unknown as IDBRequest<IDBDatabase>,
            new Event('success'),
          )
        })
        return req as unknown as IDBOpenDBRequest
      },
    } as unknown as IDBFactory

    const adapter = createWorkspaceStorage({
      indexedDBFactory: fakeFactory,
      allowLocalStorageFallback: false,
    })

    expect(await adapter.init()).toBe('indexeddb')
    expect(stores.has('meta')).toBe(true)
    expect(stores.has('presets')).toBe(true)
    expect(stores.has('snapshots')).toBe(true)

    const draft = createSampleDraft()
    await adapter.saveDraft(draft)
    expect((await adapter.loadDraft())?.params.steps).toBe(30)

    const preset = createSamplePreset()
    await adapter.putPreset(preset)
    expect((await adapter.listPresets())[0]?.name).toBe('黄昏光影片段')

    const snap = createSampleSnapshot()
    await adapter.putSnapshot(snap)
    expect((await adapter.listSnapshots())[0]?.name).toBe('基线版本')
  })

  it('round-trips full workspace, single preset, and single snapshot JSON backups', () => {
    const draft = createSampleDraft()
    const preset = createSamplePreset()
    const snapshot = createSampleSnapshot()

    const fullPayload = createFullWorkspaceBackup(draft, [preset], [snapshot])
    const parsedFull = parseAndValidateBackupJson(JSON.stringify(fullPayload))
    expect(parsedFull.ok).toBe(true)
    if (parsedFull.ok) {
      expect(parsedFull.payload.exportType).toBe('full_workspace')
      expect(parsedFull.payload.draft?.params.steps).toBe(30)
      expect(parsedFull.payload.presets).toHaveLength(1)
      expect(parsedFull.payload.snapshots).toHaveLength(1)
    }

    const parsedPreset = parseAndValidateBackupJson(
      JSON.stringify(createPresetBackup(preset)),
    )
    expect(parsedPreset.ok).toBe(true)
    if (parsedPreset.ok) {
      expect(parsedPreset.payload.exportType).toBe('preset')
      expect(parsedPreset.payload.preset?.name).toBe('黄昏光影片段')
      expect(parsedPreset.payload.preset?.includedZones).toEqual(['scene_lighting'])
    }

    const parsedSnap = parseAndValidateBackupJson(
      JSON.stringify(createSnapshotBackup(snapshot)),
    )
    expect(parsedSnap.ok).toBe(true)
    if (parsedSnap.ok) {
      expect(parsedSnap.payload.exportType).toBe('snapshot')
      expect(parsedSnap.payload.snapshot?.note).toBe('初始参数')
    }
  })

  it('rejects malformed JSON, wrong app identifier, unsupported schema version, and corrupt structures', () => {
    expect(parseAndValidateBackupJson('{not valid json').ok).toBe(false)

    const wrongApp = parseAndValidateBackupJson(
      JSON.stringify({
        app: 'OtherApp',
        exportType: 'preset',
        schemaVersion: 1,
      }),
    )
    expect(wrongApp.ok).toBe(false)

    const wrongVersion = parseAndValidateBackupJson(
      JSON.stringify({
        app: 'PromptCraft Studio',
        exportType: 'preset',
        schemaVersion: 99,
      }),
    )
    expect(wrongVersion.ok).toBe(false)

    const missingPresetBody = parseAndValidateBackupJson(
      JSON.stringify({
        app: 'PromptCraft Studio',
        exportType: 'preset',
        schemaVersion: 1,
        preset: { id: 'broken' },
      }),
    )
    expect(missingPresetBody.ok).toBe(false)

    const emptyWorkspace = parseAndValidateBackupJson(
      JSON.stringify({
        app: 'PromptCraft Studio',
        exportType: 'full_workspace',
        schemaVersion: 1,
      }),
    )
    expect(emptyWorkspace.ok).toBe(false)
  })
})
