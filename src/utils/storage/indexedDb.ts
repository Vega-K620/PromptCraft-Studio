import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  type PromptPreset,
  type WorkspaceDraft,
  type WorkspaceSnapshot,
  type ZoneId,
} from '@/core'

export type StorageBackend = 'indexeddb' | 'localstorage' | 'memory'

export interface WorkspaceStorageAdapter {
  readonly backend: StorageBackend
  init(): Promise<StorageBackend>
  loadDraft(profileId?: string): Promise<WorkspaceDraft<ZoneId> | null>
  saveDraft(draft: WorkspaceDraft<ZoneId>, profileId?: string): Promise<void>
  clearDraft(profileId?: string): Promise<void>
  listDraftProfileIds(): Promise<string[]>
  listPresets(): Promise<PromptPreset<ZoneId>[]>
  putPreset(preset: PromptPreset<ZoneId>): Promise<void>
  deletePreset(id: string): Promise<void>
  replaceAllPresets(presets: PromptPreset<ZoneId>[]): Promise<void>
  listSnapshots(): Promise<WorkspaceSnapshot<ZoneId>[]>
  putSnapshot(snapshot: WorkspaceSnapshot<ZoneId>): Promise<void>
  deleteSnapshot(id: string): Promise<void>
  replaceAllSnapshots(snapshots: WorkspaceSnapshot<ZoneId>[]): Promise<void>
}

const DB_NAME = 'PromptCraftStudioDB'
const DB_VERSION = 1

const STORE_META = 'meta'
const STORE_PRESETS = 'presets'
const STORE_SNAPSHOTS = 'snapshots'
const DRAFT_KEY = 'current_draft'
const DRAFT_KEY_PREFIX = 'draft:'

const LS_PREFIX = 'promptcraft_studio_v1:'
const LS_DRAFT_KEY = `${LS_PREFIX}draft`
const LS_DRAFT_KEY_PREFIX = `${LS_PREFIX}draft:`
const LS_PRESETS_KEY = `${LS_PREFIX}presets`
const LS_SNAPSHOTS_KEY = `${LS_PREFIX}snapshots`

const DEFAULT_PROFILE_ID = ILLUSTRIOUS_COMFYUI_PROFILE.id

function resolveMetaDraftKey(profileId?: string): string {
  if (!profileId || profileId === DEFAULT_PROFILE_ID) return DRAFT_KEY
  return `${DRAFT_KEY_PREFIX}${profileId}`
}

function resolveLsDraftKey(profileId?: string): string {
  if (!profileId || profileId === DEFAULT_PROFILE_ID) return LS_DRAFT_KEY
  return `${LS_DRAFT_KEY_PREFIX}${profileId}`
}

function resolveMemoryDraftKey(profileId?: string): string {
  return profileId || DEFAULT_PROFILE_ID
}

/**
 * Strips Vue reactive proxies and ensures plain JSON-serializable clones
 * so IndexedDB structured cloning never throws `DataCloneError`.
 */
export function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function canUseLocalStorage(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    const probe = `${LS_PREFIX}probe`
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

function openIndexedDb(idbFactory: IDBFactory, dbName = DB_NAME): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = idbFactory.open(dbName, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META)
      }
      if (!db.objectStoreNames.contains(STORE_PRESETS)) {
        db.createObjectStore(STORE_PRESETS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
    req.onblocked = () => reject(new Error('IndexedDB open request was blocked'))
  })
}

export interface CreateStorageOptions {
  /** Optional custom IDBFactory (useful for testing). */
  indexedDBFactory?: IDBFactory | null
  /** Optional custom database name (useful for isolated tests). */
  dbName?: string
  /** Optional disable localStorage fallback (e.g. force memory in isolated tests). */
  allowLocalStorageFallback?: boolean
}

/**
 * Pure local persistence adapter:
 * 1. Primary: browser IndexedDB (`PromptCraftStudioDB`)
 * 2. Fallback 1: `localStorage` (if IndexedDB is unavailable or blocked)
 * 3. Fallback 2: in-memory Map (never crashes in restricted or headless contexts)
 */
export function createWorkspaceStorage(
  options?: CreateStorageOptions,
): WorkspaceStorageAdapter {
  const dbName = options?.dbName ?? DB_NAME
  const allowLS = options?.allowLocalStorageFallback ?? true

  let activeBackend: StorageBackend = 'memory'
  let dbPromise: Promise<IDBDatabase | null> | null = null
  let initialized = false

  // In-memory fallback backing store
  const memDrafts = new Map<string, WorkspaceDraft<ZoneId>>()
  const memPresets = new Map<string, PromptPreset<ZoneId>>()
  const memSnapshots = new Map<string, WorkspaceSnapshot<ZoneId>>()

  function resolveIdbFactory(): IDBFactory | null {
    if (options && 'indexedDBFactory' in options) {
      return options.indexedDBFactory ?? null
    }
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB
    }
    return null
  }

  async function ensureInitialized(): Promise<IDBDatabase | null> {
    if (initialized && dbPromise) {
      return dbPromise
    }
    initialized = true
    const factory = resolveIdbFactory()
    if (factory) {
      dbPromise = openIndexedDb(factory, dbName)
        .then((db) => {
          activeBackend = 'indexeddb'
          return db
        })
        .catch(() => {
          activeBackend = allowLS && canUseLocalStorage() ? 'localstorage' : 'memory'
          return null
        })
      return dbPromise
    }

    activeBackend = allowLS && canUseLocalStorage() ? 'localstorage' : 'memory'
    dbPromise = Promise.resolve(null)
    return null
  }

  function readLsJson<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(key)
      if (!raw) return fallback
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  function writeLsJson(key: string, value: unknown): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // If quota exceeded or storage locked, silently degrade to memory
      activeBackend = 'memory'
    }
  }

  function sortPresetsDesc(items: PromptPreset<ZoneId>[]): PromptPreset<ZoneId>[] {
    return [...items].sort((a, b) => b.updatedAt - a.updatedAt)
  }

  function sortSnapshotsDesc(
    items: WorkspaceSnapshot<ZoneId>[],
  ): WorkspaceSnapshot<ZoneId>[] {
    return [...items].sort((a, b) => b.createdAt - a.createdAt)
  }

  return {
    get backend(): StorageBackend {
      return activeBackend
    },

    async init(): Promise<StorageBackend> {
      await ensureInitialized()
      return activeBackend
    },

    async loadDraft(profileId?: string): Promise<WorkspaceDraft<ZoneId> | null> {
      const metaKey = resolveMetaDraftKey(profileId)
      const lsKey = resolveLsDraftKey(profileId)
      const memKey = resolveMemoryDraftKey(profileId)

      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_META, 'readonly')
          const store = tx.objectStore(STORE_META)
          const res = await requestToPromise(store.get(metaKey))
          return (res as WorkspaceDraft<ZoneId> | undefined) ?? null
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        return readLsJson<WorkspaceDraft<ZoneId> | null>(lsKey, null)
      }
      const existing = memDrafts.get(memKey)
      return existing ? clonePlain(existing) : null
    },

    async saveDraft(draft: WorkspaceDraft<ZoneId>, profileId?: string): Promise<void> {
      const plain = clonePlain(draft)
      const resolvedId = profileId ?? plain.profileId ?? DEFAULT_PROFILE_ID
      const metaKey = resolveMetaDraftKey(resolvedId)
      const lsKey = resolveLsDraftKey(resolvedId)
      const memKey = resolveMemoryDraftKey(resolvedId)

      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_META, 'readwrite')
          tx.objectStore(STORE_META).put(plain, metaKey)
          await transactionDone(tx)
          return
        } catch {
          // Fall through to fallback
        }
      }
      if (activeBackend === 'localstorage') {
        writeLsJson(lsKey, plain)
      }
      memDrafts.set(memKey, plain)
    },

    async clearDraft(profileId?: string): Promise<void> {
      const metaKey = resolveMetaDraftKey(profileId)
      const lsKey = resolveLsDraftKey(profileId)
      const memKey = resolveMemoryDraftKey(profileId)

      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_META, 'readwrite')
          tx.objectStore(STORE_META).delete(metaKey)
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        try {
          window.localStorage.removeItem(lsKey)
        } catch {
          // ignore
        }
      }
      memDrafts.delete(memKey)
    },

    async listDraftProfileIds(): Promise<string[]> {
      const ids = new Set<string>()
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_META, 'readonly')
          const keys = await requestToPromise(tx.objectStore(STORE_META).getAllKeys())
          for (const k of keys) {
            if (typeof k !== 'string') continue
            if (k === DRAFT_KEY) ids.add(DEFAULT_PROFILE_ID)
            else if (k.startsWith(DRAFT_KEY_PREFIX)) ids.add(k.slice(DRAFT_KEY_PREFIX.length))
          }
          return Array.from(ids)
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        try {
          for (let i = 0; i < window.localStorage.length; i += 1) {
            const k = window.localStorage.key(i)
            if (!k) continue
            if (k === LS_DRAFT_KEY) ids.add(DEFAULT_PROFILE_ID)
            else if (k.startsWith(LS_DRAFT_KEY_PREFIX)) {
              ids.add(k.slice(LS_DRAFT_KEY_PREFIX.length))
            }
          }
        } catch {
          // ignore
        }
        return Array.from(ids)
      }
      return Array.from(memDrafts.keys())
    },

    async listPresets(): Promise<PromptPreset<ZoneId>[]> {
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_PRESETS, 'readonly')
          const res = await requestToPromise(tx.objectStore(STORE_PRESETS).getAll())
          return sortPresetsDesc((res as PromptPreset<ZoneId>[]) ?? [])
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        return sortPresetsDesc(readLsJson<PromptPreset<ZoneId>[]>(LS_PRESETS_KEY, []))
      }
      return sortPresetsDesc(Array.from(memPresets.values()).map(clonePlain))
    },

    async putPreset(preset: PromptPreset<ZoneId>): Promise<void> {
      const plain = clonePlain(preset)
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_PRESETS, 'readwrite')
          tx.objectStore(STORE_PRESETS).put(plain)
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        const list = readLsJson<PromptPreset<ZoneId>[]>(LS_PRESETS_KEY, [])
        const idx = list.findIndex((p) => p.id === plain.id)
        if (idx >= 0) list[idx] = plain
        else list.unshift(plain)
        writeLsJson(LS_PRESETS_KEY, list)
      }
      memPresets.set(plain.id, plain)
    },

    async deletePreset(id: string): Promise<void> {
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_PRESETS, 'readwrite')
          tx.objectStore(STORE_PRESETS).delete(id)
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        const list = readLsJson<PromptPreset<ZoneId>[]>(LS_PRESETS_KEY, []).filter(
          (p) => p.id !== id,
        )
        writeLsJson(LS_PRESETS_KEY, list)
      }
      memPresets.delete(id)
    },

    async replaceAllPresets(presets: PromptPreset<ZoneId>[]): Promise<void> {
      const plainList = presets.map(clonePlain)
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_PRESETS, 'readwrite')
          const store = tx.objectStore(STORE_PRESETS)
          store.clear()
          for (const item of plainList) {
            store.put(item)
          }
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        writeLsJson(LS_PRESETS_KEY, plainList)
      }
      memPresets.clear()
      for (const item of plainList) {
        memPresets.set(item.id, item)
      }
    },

    async listSnapshots(): Promise<WorkspaceSnapshot<ZoneId>[]> {
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readonly')
          const res = await requestToPromise(tx.objectStore(STORE_SNAPSHOTS).getAll())
          return sortSnapshotsDesc((res as WorkspaceSnapshot<ZoneId>[]) ?? [])
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        return sortSnapshotsDesc(
          readLsJson<WorkspaceSnapshot<ZoneId>[]>(LS_SNAPSHOTS_KEY, []),
        )
      }
      return sortSnapshotsDesc(Array.from(memSnapshots.values()).map(clonePlain))
    },

    async putSnapshot(snapshot: WorkspaceSnapshot<ZoneId>): Promise<void> {
      const plain = clonePlain(snapshot)
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
          tx.objectStore(STORE_SNAPSHOTS).put(plain)
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        const list = readLsJson<WorkspaceSnapshot<ZoneId>[]>(LS_SNAPSHOTS_KEY, [])
        const idx = list.findIndex((s) => s.id === plain.id)
        if (idx >= 0) list[idx] = plain
        else list.unshift(plain)
        writeLsJson(LS_SNAPSHOTS_KEY, list)
      }
      memSnapshots.set(plain.id, plain)
    },

    async deleteSnapshot(id: string): Promise<void> {
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
          tx.objectStore(STORE_SNAPSHOTS).delete(id)
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        const list = readLsJson<WorkspaceSnapshot<ZoneId>[]>(
          LS_SNAPSHOTS_KEY,
          [],
        ).filter((s) => s.id !== id)
        writeLsJson(LS_SNAPSHOTS_KEY, list)
      }
      memSnapshots.delete(id)
    },

    async replaceAllSnapshots(snapshots: WorkspaceSnapshot<ZoneId>[]): Promise<void> {
      const plainList = snapshots.map(clonePlain)
      const db = await ensureInitialized()
      if (db) {
        try {
          const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
          const store = tx.objectStore(STORE_SNAPSHOTS)
          store.clear()
          for (const item of plainList) {
            store.put(item)
          }
          await transactionDone(tx)
          return
        } catch {
          // Fall through
        }
      }
      if (activeBackend === 'localstorage') {
        writeLsJson(LS_SNAPSHOTS_KEY, plainList)
      }
      memSnapshots.clear()
      for (const item of plainList) {
        memSnapshots.set(item.id, item)
      }
    },
  }
}

export const defaultWorkspaceStorage: WorkspaceStorageAdapter =
  createWorkspaceStorage()
