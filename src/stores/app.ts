import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  getBuiltinPromptProfile,
  type PromptProfile,
} from '@/core'

export type WorkspaceView = 'prompt' | 'params' | 'debug'
export type ThemeMode = 'dark' | 'light'
export type ImportModalTab = 'png' | 'text'

export interface AppToast {
  id: number
  text: string
  tone: 'success' | 'info' | 'warning'
}

const THEME_STORAGE_KEY = 'promptcraft_theme_v1'
const NSFW_AGE_VERIFIED_KEY = 'promptcraft_nsfw_18_verified_v1'

function readStoredNsfwAgeVerified(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(NSFW_AGE_VERIFIED_KEY) === 'true'
    }
  } catch {
    // Ignore storage access restrictions
  }
  return false
}

function readStoredTheme(): ThemeMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === 'light' || saved === 'dark') {
        return saved
      }
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'dark'
}

function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = mode
  if (mode === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  if (typeof window !== 'undefined' && window.promptcraftDesktop?.isElectron) {
    root.classList.add('is-electron')
    window.promptcraftDesktop.setTitleBarTheme(mode)
  }
}

export const useAppStore = defineStore('app', () => {
  const activeProfileId = ref<string>(ILLUSTRIOUS_COMFYUI_PROFILE.id)
  const activeView = ref<WorkspaceView>('prompt')
  const theme = ref<ThemeMode>(readStoredTheme())

  const importModalOpen = ref(false)
  const importModalTab = ref<ImportModalTab>('png')
  const pendingDroppedPngFile = ref<File | null>(null)
  const shortcutsModalOpen = ref(false)

  // 18+ NSFW option card state (always hidden by default on startup)
  const nsfwAgeVerified = ref<boolean>(readStoredNsfwAgeVerified())
  const nsfwCardEnabled = ref<boolean>(false)
  const ageGateModalOpen = ref<boolean>(false)

  const toast = ref<AppToast | null>(null)
  let toastSeq = 0
  let toastTimer: ReturnType<typeof setTimeout> | null = null

  applyThemeToDocument(theme.value)

  const activeProfile = computed<PromptProfile<string>>(
    () =>
      getBuiltinPromptProfile(activeProfileId.value) ??
      ILLUSTRIOUS_COMFYUI_PROFILE,
  )

  function setActiveView(view: WorkspaceView): void {
    activeView.value = view
  }

  function setTheme(mode: ThemeMode): void {
    theme.value = mode
    applyThemeToDocument(mode)
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, mode)
      }
    } catch {
      // Ignore storage write failure
    }
  }

  function toggleTheme(): void {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  function openImportModal(tab: ImportModalTab = 'png', droppedFile?: File | null): void {
    importModalTab.value = tab
    if (droppedFile !== undefined) {
      pendingDroppedPngFile.value = droppedFile
    }
    shortcutsModalOpen.value = false
    importModalOpen.value = true
  }

  function closeImportModal(): void {
    importModalOpen.value = false
    pendingDroppedPngFile.value = null
  }

  function consumePendingDroppedPng(): File | null {
    const file = pendingDroppedPngFile.value
    pendingDroppedPngFile.value = null
    return file
  }

  function openShortcutsModal(): void {
    importModalOpen.value = false
    shortcutsModalOpen.value = true
  }

  function closeShortcutsModal(): void {
    shortcutsModalOpen.value = false
  }

  function requestEnableNsfwCard(): void {
    if (nsfwCardEnabled.value) return
    if (nsfwAgeVerified.value) {
      nsfwCardEnabled.value = true
      return
    }
    importModalOpen.value = false
    shortcutsModalOpen.value = false
    ageGateModalOpen.value = true
  }

  function confirmAgeGateAndEnableNsfw(rememberChoice = true): void {
    nsfwAgeVerified.value = true
    nsfwCardEnabled.value = true
    ageGateModalOpen.value = false
    if (rememberChoice) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(NSFW_AGE_VERIFIED_KEY, 'true')
        }
      } catch {
        // Ignore storage write failure
      }
    }
  }

  function closeAgeGateModal(): void {
    ageGateModalOpen.value = false
  }

  function disableNsfwCard(resetAgeVerification = false): void {
    nsfwCardEnabled.value = false
    if (resetAgeVerification) {
      nsfwAgeVerified.value = false
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(NSFW_AGE_VERIFIED_KEY)
        }
      } catch {
        // Ignore storage write failure
      }
    }
  }

  function showToast(
    text: string,
    tone: 'success' | 'info' | 'warning' = 'success',
    durationMs = 2600,
  ): void {
    toastSeq += 1
    toast.value = { id: toastSeq, text, tone }
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.value = null
      toastTimer = null
    }, durationMs)
  }

  function dismissToast(): void {
    toast.value = null
    if (toastTimer) {
      clearTimeout(toastTimer)
      toastTimer = null
    }
  }

  return {
    activeProfileId,
    activeProfile,
    activeView,
    theme,
    importModalOpen,
    importModalTab,
    pendingDroppedPngFile,
    shortcutsModalOpen,
    nsfwAgeVerified,
    nsfwCardEnabled,
    ageGateModalOpen,
    toast,
    setActiveView,
    setTheme,
    toggleTheme,
    openImportModal,
    closeImportModal,
    consumePendingDroppedPng,
    openShortcutsModal,
    closeShortcutsModal,
    requestEnableNsfwCard,
    confirmAgeGateAndEnableNsfw,
    closeAgeGateModal,
    disableNsfwCard,
    showToast,
    dismissToast,
  }
})
