<script setup lang="ts">
import {
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import {
  BookOpen,
  Layers,
  Terminal,
  ImageUp,
  CheckCircle2,
  Info,
  AlertTriangle,
  X,
} from 'lucide-vue-next'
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

// Lazy-load modal dialogs per Vue 3 performance best practices
const ImportModal = defineAsyncComponent(
  () => import('@/components/import/ImportModal.vue'),
)
const ShortcutsHelpModal = defineAsyncComponent(
  () => import('@/components/ShortcutsHelpModal.vue'),
)
const NsfwAgeGateModal = defineAsyncComponent(
  () => import('@/components/NsfwAgeGateModal.vue'),
)

const app = useAppStore()
const catalog = useCatalogStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

// Responsive mobile/tablet pane switcher for prompt view (desktop >= lg shows all 3 columns)
const mobilePane = ref<'catalog' | 'board' | 'output'>('board')

// Warm-layer stage state machine (visibility: hidden instead of display: none avoids
// full-document layout/raster rebuilds on view switch for silky GPU-composited transitions)
type ViewId = 'prompt' | 'params' | 'debug'
type StagePhase = 'pc-stage-ready' | 'pc-stage-enter' | 'pc-stage-leave' | 'pc-stage-idle'

const viewPhases = ref<Record<ViewId, StagePhase>>({
  prompt: 'pc-stage-ready',
  params: 'pc-stage-idle',
  debug: 'pc-stage-idle',
})
const leaveTimers: Partial<Record<ViewId, ReturnType<typeof setTimeout>>> = {}

watch(
  () => app.activeView,
  (nextView, prevView) => {
    if (!prevView || nextView === prevView) return

    if (leaveTimers[nextView]) {
      clearTimeout(leaveTimers[nextView])
      delete leaveTimers[nextView]
    }
    if (leaveTimers[prevView]) {
      clearTimeout(leaveTimers[prevView])
      delete leaveTimers[prevView]
    }

    // Any third view that was still leaving snaps cleanly to idle
    for (const id of ['prompt', 'params', 'debug'] as const) {
      if (id !== nextView && id !== prevView && viewPhases.value[id] !== 'pc-stage-idle') {
        if (leaveTimers[id]) {
          clearTimeout(leaveTimers[id])
          delete leaveTimers[id]
        }
        viewPhases.value[id] = 'pc-stage-idle'
      }
    }

    viewPhases.value[prevView] = 'pc-stage-leave'
    viewPhases.value[nextView] = 'pc-stage-enter'

    leaveTimers[prevView] = setTimeout(() => {
      if (app.activeView !== prevView) {
        viewPhases.value[prevView] = 'pc-stage-idle'
      }
      delete leaveTimers[prevView]
    }, 240)
  },
)

// Keep lazy-loaded teleported modals mounted after first open so enter/leave transitions run smoothly
const importModalMounted = ref(false)
const shortcutsModalMounted = ref(false)

watch(
  () => app.importModalOpen,
  (open) => {
    if (open) importModalMounted.value = true
  },
  { immediate: true },
)

watch(
  () => app.shortcutsModalOpen,
  (open) => {
    if (open) shortcutsModalMounted.value = true
  },
  { immediate: true },
)

// Global drag-and-drop overlay state for ComfyUI PNG files
const globalFileDragActive = ref(false)
let globalDragDepth = 0

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  return target.isContentEditable
}

async function focusCatalogSearch() {
  app.setActiveView('prompt')
  mobilePane.value = 'catalog'
  await nextTick()
  const input = document.getElementById('catalog-search-input')
  if (input instanceof HTMLInputElement) {
    input.focus()
    input.select()
  }
}

function handleGlobalKeydown(event: KeyboardEvent) {
  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()

  // Ctrl/Cmd + K -> Focus catalog search
  if (mod && !event.shiftKey && !event.altKey && key === 'k') {
    event.preventDefault()
    if (app.importModalOpen) app.closeImportModal()
    if (app.shortcutsModalOpen) app.closeShortcutsModal()
    if (app.ageGateModalOpen) app.closeAgeGateModal()
    void focusCatalogSearch()
    return
  }

  // Ctrl/Cmd + I -> Open PNG / Smart Text Import modal
  if (mod && !event.shiftKey && !event.altKey && key === 'i') {
    event.preventDefault()
    app.openImportModal('png')
    return
  }

  // Ctrl/Cmd + Shift + S -> Quick capture snapshot
  if (mod && event.shiftKey && !event.altKey && key === 's') {
    event.preventDefault()
    void workspace.createSnapshot().then((snap) => {
      app.showToast(`已捕获历史快照「${snap.name}」`, 'success')
    })
    return
  }

  // Alt + 1 / 2 / 3 -> Switch top-level workspace views
  if (event.altKey && !mod && !event.shiftKey) {
    if (event.key === '1') {
      event.preventDefault()
      app.setActiveView('prompt')
      return
    }
    if (event.key === '2') {
      event.preventDefault()
      app.setActiveView('params')
      return
    }
    if (event.key === '3') {
      event.preventDefault()
      app.setActiveView('debug')
      return
    }
  }

  // Non-editable single-key shortcuts
  if (!mod && !event.altKey && !isEditableElement(event.target)) {
    if (event.key === '/' && !app.importModalOpen && !app.shortcutsModalOpen) {
      event.preventDefault()
      void focusCatalogSearch()
      return
    }
    if (event.key === '?') {
      event.preventDefault()
      if (app.shortcutsModalOpen) {
        app.closeShortcutsModal()
      } else {
        app.openShortcutsModal()
      }
      return
    }
  }
}

function isFileDragEvent(event: DragEvent): boolean {
  const types = event.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes('Files')
}

function handleWindowDragEnter(event: DragEvent) {
  if (!isFileDragEvent(event)) return
  event.preventDefault()
  globalDragDepth += 1
  globalFileDragActive.value = true
}

function handleWindowDragOver(event: DragEvent) {
  if (!isFileDragEvent(event)) return
  event.preventDefault()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy'
  }
}

function handleWindowDragLeave(event: DragEvent) {
  if (!isFileDragEvent(event)) return
  globalDragDepth = Math.max(0, globalDragDepth - 1)
  if (globalDragDepth === 0) {
    globalFileDragActive.value = false
  }
}

function handleWindowDrop(event: DragEvent) {
  if (!isFileDragEvent(event)) return
  event.preventDefault()
  globalDragDepth = 0
  globalFileDragActive.value = false

  const files = event.dataTransfer?.files
  if (!files || files.length === 0) return

  const pngFile = Array.from(files).find(
    (f) => f.type === 'image/png' || f.name.toLowerCase().endsWith('.png'),
  )

  if (pngFile) {
    app.openImportModal('png', pngFile)
  } else {
    app.showToast('请拖入 ComfyUI 生成的 .png 图片文件以反解析元数据', 'warning')
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleGlobalKeydown)
  window.addEventListener('dragenter', handleWindowDragEnter)
  window.addEventListener('dragover', handleWindowDragOver)
  window.addEventListener('dragleave', handleWindowDragLeave)
  window.addEventListener('drop', handleWindowDrop)

  await Promise.all([
    catalog.loadCatalogs(),
    paramsStore.loadKnowledgeBase(),
    workspace.hydrateFromStorage(),
  ])
  workspace.enableAutoSave()
})

onBeforeUnmount(() => {
  for (const timer of Object.values(leaveTimers)) {
    if (timer) clearTimeout(timer)
  }
  window.removeEventListener('keydown', handleGlobalKeydown)
  window.removeEventListener('dragenter', handleWindowDragEnter)
  window.removeEventListener('dragover', handleWindowDragOver)
  window.removeEventListener('dragleave', handleWindowDragLeave)
  window.removeEventListener('drop', handleWindowDrop)
})
</script>

<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-[#0F172A] text-[#F8FAFC]">
    <WorkbenchHeader />

    <!-- Warm GPU-Composited Workspace Stage (zero display:none reflow on view switches) -->
    <div class="pc-stage-host relative flex-1 min-h-0 overflow-hidden">
      <!-- View 1: Structured Prompt Workbench -->
      <main
        class="pc-view-pane flex flex-col overflow-hidden"
        :class="viewPhases.prompt"
        :aria-hidden="app.activeView !== 'prompt'"
        :inert="app.activeView !== 'prompt'"
        aria-label="结构化提示词编排工作台"
      >
        <!-- Mobile / Tablet Pane Switcher (< lg) -->
        <div
          class="pc-pane-top flex lg:hidden shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-2 py-1.5 gap-1.5"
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
            class="pc-pane-left"
            :class="mobilePane === 'catalog' ? 'flex' : 'hidden lg:flex'"
          />
          <ZoneBoard
            class="pc-pane-center"
            :class="mobilePane === 'board' ? 'flex' : 'hidden lg:flex'"
          />
          <OutputPanel
            class="pc-pane-right"
            :class="mobilePane === 'output' ? 'flex' : 'hidden lg:flex'"
          />
        </div>
      </main>

      <!-- View 2: ComfyUI Generation Parameters Visual Guide -->
      <ParamsWorkbench
        class="pc-view-pane"
        :class="viewPhases.params"
        :aria-hidden="app.activeView !== 'params'"
        :inert="app.activeView !== 'params'"
      />

      <!-- View 3: Debug, Preset Library & Snapshot A/B Diff Workbench -->
      <DebugWorkbench
        class="pc-view-pane"
        :class="viewPhases.debug"
        :aria-hidden="app.activeView !== 'debug'"
        :inert="app.activeView !== 'debug'"
      />
    </div>

    <!-- Global PNG Drag-and-Drop Overlay -->
    <Transition name="pc-fade">
      <div
        v-if="globalFileDragActive && !app.importModalOpen"
        class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-6"
      >
        <div
          class="flex max-w-md flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-emerald-400 bg-[#131B2E]/95 px-8 py-10 text-center shadow-2xl"
        >
          <div
            class="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-400"
          >
            <ImageUp class="h-7 w-7" />
          </div>
          <p class="text-base font-semibold text-slate-50">
            松开鼠标解析 ComfyUI PNG 元数据
          </p>
          <p class="text-xs text-slate-300">
            纯本地反解析 <code class="font-mono text-emerald-300">prompt</code> / <code class="font-mono text-emerald-300">workflow</code> 节点图，自动提取词条与采样参数
          </p>
        </div>
      </div>
    </Transition>

    <!-- Lazy-Loaded Import, Shortcuts & 18+ Age Gate Modals -->
    <ImportModal v-if="importModalMounted" />
    <ShortcutsHelpModal v-if="shortcutsModalMounted" />
    <Transition name="pc-modal">
      <NsfwAgeGateModal v-if="app.ageGateModalOpen" />
    </Transition>

    <!-- Accessible Global Status Toast -->
    <Transition name="pc-toast">
      <div
        v-if="app.toast"
        role="status"
        aria-live="polite"
        class="fixed bottom-12 right-4 z-50 flex max-w-sm items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl"
        :class="
          app.toast.tone === 'warning'
            ? 'border-amber-500/50 bg-[#1B2336] text-amber-200'
            : app.toast.tone === 'info'
              ? 'border-sky-500/50 bg-[#1B2336] text-sky-200'
              : 'border-emerald-500/50 bg-[#1B2336] text-emerald-200'
        "
      >
        <AlertTriangle
          v-if="app.toast.tone === 'warning'"
          class="h-4 w-4 shrink-0 text-amber-400"
        />
        <Info
          v-else-if="app.toast.tone === 'info'"
          class="h-4 w-4 shrink-0 text-sky-400"
        />
        <CheckCircle2 v-else class="h-4 w-4 shrink-0 text-emerald-400" />
        <span class="leading-snug">{{ app.toast.text }}</span>
        <button
          type="button"
          class="ml-1 rounded p-0.5 text-slate-400 hover:text-slate-100"
          aria-label="关闭通知"
          @click="app.dismissToast()"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </Transition>
  </div>
</template>
