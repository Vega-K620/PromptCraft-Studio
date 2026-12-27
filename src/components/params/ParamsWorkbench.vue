<script setup lang="ts">
import { ref } from 'vue'
import { Palette, SlidersHorizontal, Eye } from 'lucide-vue-next'
import StylePresetsSidebar from './StylePresetsSidebar.vue'
import ResolutionBucketCard from './ResolutionBucketCard.vue'
import SamplerControlsCard from './SamplerControlsCard.vue'
import ParamImpactSidebar from './ParamImpactSidebar.vue'

const mobilePane = ref<'presets' | 'controls' | 'impacts'>('controls')
</script>

<template>
  <div class="flex flex-1 min-h-0 flex-col overflow-hidden">
    <!-- Mobile / Tablet Pane Switcher (< lg) -->
    <div
      class="flex lg:hidden shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-2 py-1.5 gap-1.5"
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
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'impacts'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'impacts'"
      >
        <Eye class="h-3.5 w-3.5" />
        <span>影响与摘要</span>
      </button>
    </div>

    <!-- Three-Column Desktop Parameters Workbench -->
    <div
      class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_350px] xl:grid-cols-[340px_minmax(0,1fr)_380px]"
    >
      <StylePresetsSidebar
        :class="mobilePane === 'presets' ? 'flex' : 'hidden lg:flex'"
      />

      <main
        class="flex-1 min-h-0 overflow-y-auto pc-scroll bg-[#0F172A] p-4 space-y-4"
        :class="mobilePane === 'controls' ? 'block' : 'hidden lg:block'"
        aria-label="ComfyUI 生图参数配置工作区"
      >
        <ResolutionBucketCard />
        <SamplerControlsCard />
      </main>

      <ParamImpactSidebar
        :class="mobilePane === 'impacts' ? 'flex' : 'hidden lg:flex'"
      />
    </div>
  </div>
</template>
