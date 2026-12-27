<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { BookOpen, Layers, Terminal } from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import WorkbenchHeader from '@/components/WorkbenchHeader.vue'
import CatalogPanel from '@/components/CatalogPanel.vue'
import ZoneBoard from '@/components/ZoneBoard.vue'
import OutputPanel from '@/components/OutputPanel.vue'

const catalog = useCatalogStore()

// Responsive mobile/tablet pane switcher (desktop >= lg shows all 3 columns simultaneously)
const mobilePane = ref<'catalog' | 'board' | 'output'>('board')

onMounted(() => {
  void catalog.loadCatalogs()
})
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-[#0F172A] text-[#F8FAFC]">
    <WorkbenchHeader />

    <!-- Mobile / Tablet Pane Switcher (< lg) -->
    <div
      class="flex lg:hidden shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-2 py-1.5 gap-1.5"
    >
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'catalog'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'catalog'"
      >
        <BookOpen class="h-3.5 w-3.5" />
        <span>备选词库</span>
      </button>
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'board'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'board'"
      >
        <Layers class="h-3.5 w-3.5" />
        <span>分区轨道</span>
      </button>
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors"
        :class="
          mobilePane === 'output'
            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
            : 'bg-[#1B2336] text-slate-400'
        "
        @click="mobilePane = 'output'"
      >
        <Terminal class="h-3.5 w-3.5" />
        <span>实时输出</span>
      </button>
    </div>

    <!-- Three-Column Desktop Workbench Shell -->
    <div
      class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_330px] xl:grid-cols-[340px_minmax(0,1fr)_360px]"
    >
      <CatalogPanel
        :class="mobilePane === 'catalog' ? 'flex' : 'hidden lg:flex'"
      />
      <ZoneBoard
        :class="mobilePane === 'board' ? 'flex' : 'hidden lg:flex'"
      />
      <OutputPanel
        :class="mobilePane === 'output' ? 'flex' : 'hidden lg:flex'"
      />
    </div>
  </div>
</template>
