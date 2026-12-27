<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { BookOpen, Layers, Terminal } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useCatalogStore } from '@/stores/catalog'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'
import WorkbenchHeader from '@/components/WorkbenchHeader.vue'
import CatalogPanel from '@/components/CatalogPanel.vue'
import ZoneBoard from '@/components/ZoneBoard.vue'
import OutputPanel from '@/components/OutputPanel.vue'
import ParamsWorkbench from '@/components/params/ParamsWorkbench.vue'
import DebugWorkbench from '@/components/debug/DebugWorkbench.vue'

const app = useAppStore()
const catalog = useCatalogStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

// Responsive mobile/tablet pane switcher for prompt view (desktop >= lg shows all 3 columns)
const mobilePane = ref<'catalog' | 'board' | 'output'>('board')

onMounted(async () => {
  await Promise.all([
    catalog.loadCatalogs(),
    paramsStore.loadKnowledgeBase(),
    workspace.hydrateFromStorage(),
  ])
  workspace.enableAutoSave()
})
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-[#0F172A] text-[#F8FAFC]">
    <WorkbenchHeader />

    <!-- View 1: Structured Prompt Workbench (v-show preserves scroll & editing state losslessly) -->
    <div
      v-show="app.activeView === 'prompt'"
      class="flex flex-1 min-h-0 flex-col overflow-hidden"
    >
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

    <!-- View 2: ComfyUI Generation Parameters Visual Guide -->
    <ParamsWorkbench v-show="app.activeView === 'params'" />

    <!-- View 3: Debug, Preset Library & Snapshot A/B Diff Workbench -->
    <DebugWorkbench v-show="app.activeView === 'debug'" />
  </div>
</template>
