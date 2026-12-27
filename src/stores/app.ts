import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  getBuiltinPromptProfile,
  type PromptProfile,
} from '@/core'

export type WorkspaceView = 'prompt' | 'params' | 'debug'

export const useAppStore = defineStore('app', () => {
  const activeProfileId = ref<string>(ILLUSTRIOUS_COMFYUI_PROFILE.id)
  const activeView = ref<WorkspaceView>('prompt')

  const activeProfile = computed<PromptProfile<string>>(
    () =>
      getBuiltinPromptProfile(activeProfileId.value) ??
      ILLUSTRIOUS_COMFYUI_PROFILE,
  )

  function setActiveView(view: WorkspaceView): void {
    activeView.value = view
  }

  return {
    activeProfileId,
    activeProfile,
    activeView,
    setActiveView,
  }
})
