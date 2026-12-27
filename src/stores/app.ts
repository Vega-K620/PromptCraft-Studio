import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  ILLUSTRIOUS_COMFYUI_PROFILE,
  getBuiltinPromptProfile,
  type PromptProfile,
} from '@/core'

export const useAppStore = defineStore('app', () => {
  const activeProfileId = ref<string>(ILLUSTRIOUS_COMFYUI_PROFILE.id)

  const activeProfile = computed<PromptProfile<string>>(
    () =>
      getBuiltinPromptProfile(activeProfileId.value) ??
      ILLUSTRIOUS_COMFYUI_PROFILE,
  )

  return {
    activeProfileId,
    activeProfile,
  }
})
