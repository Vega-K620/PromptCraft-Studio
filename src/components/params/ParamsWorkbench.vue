<script setup lang="ts">
import { ref } from 'vue'
import { Palette, SlidersHorizontal, Info } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useParamsStore } from '@/stores/params'
import StylePresetsSidebar from './StylePresetsSidebar.vue'
import ResolutionBucketCard from './ResolutionBucketCard.vue'
import SamplerControlsCard from './SamplerControlsCard.vue'

const app = useAppStore()
const paramsStore = useParamsStore()
const mobilePane = ref<'presets' | 'controls'>('controls')
</script>

<template>
  <div class="flex flex-1 min-h-0 flex-col overflow-hidden">
    <!-- Mobile / Tablet Pane Switcher (< lg) -->
    <div
      class="pc-pane-top flex lg:hidden shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-2 py-1.5 gap-1.5"
    >
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'presets'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'presets'"
      >
        <Palette class="h-3.5 w-3.5" />
        <span>画风套餐</span>
      </button>
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'controls'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'controls'"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" />
        <span>参数调节</span>
      </button>
    </div>

    <!-- Two-Column Desktop Parameters Workbench -->
    <div
      class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]"
    >
      <StylePresetsSidebar
        class="pc-pane-left"
        :class="mobilePane === 'presets' ? 'flex' : 'hidden lg:flex'"
      />

      <main
        class="pc-pane-center flex-1 min-h-0 overflow-y-auto pc-scroll bg-[#0F172A] p-4 space-y-4"
        :class="mobilePane === 'controls' ? 'block' : 'hidden lg:block'"
        aria-label="ComfyUI 生图参数配置工作区"
      >
        <div
          class="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-[#161F34]/85 px-3.5 py-2.5 text-xs text-slate-300"
        >
          <Info class="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          <div class="min-w-0 leading-relaxed space-y-0.5">
            <div>
              <span class="font-semibold text-slate-100">{{ paramsStore.profile.name }}</span>
              <span class="mx-1.5 text-slate-500">×</span>
              <span class="font-semibold text-sky-300">{{ paramsStore.client.name }}</span>
              <span class="mx-1.5 text-slate-600">·</span>
              <span>{{ paramsStore.profile.guidanceHint }}</span>
            </div>
            <p class="text-[11px] text-slate-400">
              {{ app.modelClientCompatibility.note }}
            </p>
          </div>
        </div>
        <ResolutionBucketCard />
        <SamplerControlsCard />
      </main>
    </div>
  </div>
</template>
