<script setup lang="ts">
import { ref } from 'vue'
import {
  Layers,
  Sparkles,
  ChevronsUpDown,
  RotateCcw,
  Trash2,
  SlidersHorizontal,
  History,
  FileCode2,
  Camera,
  Check,
  ImageUp,
  Sun,
  Moon,
  Keyboard,
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useCatalogStore } from '@/stores/catalog'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'

const app = useAppStore()
const editor = useEditorStore()
const catalog = useCatalogStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

const confirmClear = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

const quickSnapSaved = ref(false)
let quickSnapTimer: ReturnType<typeof setTimeout> | null = null

const allCollapsed = ref(false)

async function handleQuickSnapshot() {
  const snap = await workspace.createSnapshot()
  quickSnapSaved.value = true
  app.showToast(`已保存快照「${snap.name}」`, 'success')
  if (quickSnapTimer) clearTimeout(quickSnapTimer)
  quickSnapTimer = setTimeout(() => {
    quickSnapSaved.value = false
  }, 1800)
}

function handleToggleTheme() {
  app.toggleTheme()
  app.showToast(
    app.theme === 'dark' ? '已切换至 OLED 暗色工作台主题' : '已切换至明亮高对比工作台主题',
    'info',
    1800,
  )
}

function handleToggleCollapseAll() {
  allCollapsed.value = !allCollapsed.value
  editor.setAllZonesCollapsed(allCollapsed.value)
}

function handleClearClick() {
  if (!confirmClear.value) {
    confirmClear.value = true
    if (clearTimer) clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      confirmClear.value = false
    }, 3000)
    return
  }
  editor.clearDocument()
  confirmClear.value = false
  if (clearTimer) clearTimeout(clearTimer)
}
</script>

<template>
  <header
    class="pc-titlebar-drag h-13 shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 select-none"
  >
    <!-- Left: Brand + Profile -->
    <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
      <div
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-400"
      >
        <Layers class="h-4 w-4" />
      </div>
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="text-sm font-semibold tracking-tight text-slate-50 truncate">
            PromptCraft Studio
          </h1>
          <span
            class="hidden sm:inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 shrink-0"
          >
            {{ editor.profile.id }}
          </span>
        </div>
        <p class="text-[11px] text-slate-400 truncate hidden md:block">
          结构化分区编排 · ComfyUI 生图参数向导 · 无损实时编译
        </p>
      </div>
    </div>

    <!-- Center: Workspace Navigation (Prompt Editor + Params Guide active, Phase 4 reserved) -->
    <nav
      aria-label="工作区模块导航"
      class="flex items-center gap-1 rounded-lg bg-[#0F172A] p-1 border border-slate-700/50 shrink-0"
    >
      <button
        type="button"
        :aria-current="app.activeView === 'prompt' ? 'page' : undefined"
        class="inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors"
        :class="
          app.activeView === 'prompt'
            ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60 shadow-xs'
            : 'text-slate-400 hover:text-slate-200 border border-transparent'
        "
        @click="app.setActiveView('prompt')"
      >
        <FileCode2
          class="h-3.5 w-3.5 shrink-0"
          :class="app.activeView === 'prompt' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>提示词编排</span>
      </button>

      <button
        type="button"
        :aria-current="app.activeView === 'params' ? 'page' : undefined"
        class="inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors"
        :class="
          app.activeView === 'params'
            ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60 shadow-xs'
            : 'text-slate-400 hover:text-slate-200 border border-transparent'
        "
        @click="app.setActiveView('params')"
      >
        <SlidersHorizontal
          class="h-3.5 w-3.5 shrink-0"
          :class="app.activeView === 'params' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>生图参数</span>
      </button>

      <button
        type="button"
        :aria-current="app.activeView === 'debug' ? 'page' : undefined"
        class="inline-flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors"
        :class="
          app.activeView === 'debug'
            ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60 shadow-xs'
            : 'text-slate-400 hover:text-slate-200 border border-transparent'
        "
        @click="app.setActiveView('debug')"
      >
        <History
          class="h-3.5 w-3.5 shrink-0"
          :class="app.activeView === 'debug' ? 'text-emerald-400' : 'text-slate-400'"
        />
        <span>调试与快照</span>
        <span
          v-if="workspace.snapshots.length > 0"
          class="hidden sm:inline font-mono text-[10px] rounded bg-slate-800 px-1 py-0.2 text-slate-300"
        >
          {{ workspace.snapshots.length }}
        </span>
      </button>
    </nav>

    <!-- Right: Contextual Stats + Quick Actions -->
    <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <!-- Global Import PNG / Smart Text Button -->
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors duration-150 hover:bg-emerald-500/20 hover:text-emerald-200"
        title="导入 ComfyUI PNG 元数据或外部纯文本智能拆块 (Ctrl+I)"
        aria-label="导入 PNG 或文本"
        @click="app.openImportModal('png')"
      >
        <ImageUp class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden md:inline">导入 PNG/文本</span>
      </button>

      <template v-if="app.activeView === 'prompt'">
        <div
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span>
            词库 <strong class="text-slate-200">{{ catalog.danbooruIndex.length.toLocaleString() }}</strong>
          </span>
          <span class="text-slate-600">|</span>
          <span>
            激活 <strong class="text-emerald-400">{{ editor.documentStats.activeTokens }}</strong>
          </span>
          <span v-if="editor.documentStats.mutedTokens > 0">
            静音 <strong class="text-amber-400">{{ editor.documentStats.mutedTokens }}</strong>
          </span>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            quickSnapSaved
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300'
          "
          title="快速保存当前提示词与参数为一版历史快照 (Ctrl+Shift+S)"
          aria-label="快速打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden xl:inline">{{ quickSnapSaved ? '已快照' : '打快照' }}</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors duration-150 hover:border-emerald-500/50 hover:text-emerald-300"
          title="载入一组标准 Illustrious 正负面起手词，快速体验选词、冲突与输出"
          aria-label="载入起手模板"
          @click="editor.loadStarterTemplate()"
        >
          <Sparkles class="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span class="hidden lg:inline">起手模板</span>
        </button>

        <button
          type="button"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
          title="折叠或展开全部分区"
          aria-label="折叠或展开全部分区"
          @click="handleToggleCollapseAll"
        >
          <ChevronsUpDown class="h-3.5 w-3.5 shrink-0" />
        </button>

        <button
          type="button"
          class="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
          title="恢复默认 8 大分区输出语序"
          aria-label="恢复默认分区语序"
          @click="editor.resetZoneOrder()"
        >
          <RotateCcw class="h-3.5 w-3.5 shrink-0" />
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            confirmClear
              ? 'border-red-500 bg-red-500/20 text-red-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-red-500/50 hover:text-red-300'
          "
          :title="confirmClear ? '再次点击确认清空全部已选词条' : '清空全部已选词条'"
          :aria-label="confirmClear ? '再次点击确认清空全部已选词条' : '清空全部已选词条'"
          @click="handleClearClick"
        >
          <Trash2 class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">{{ confirmClear ? '确认清空' : '清空' }}</span>
        </button>
      </template>

      <template v-else-if="app.activeView === 'params'">
        <div
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span class="text-emerald-300">
            {{ paramsStore.params.width }}×{{ paramsStore.params.height }}
          </span>
          <span class="text-slate-600">|</span>
          <span>{{ paramsStore.params.steps }}s</span>
          <span class="text-slate-600">|</span>
          <span>CFG {{ paramsStore.params.cfg.toFixed(1) }}</span>
          <span class="text-slate-600">|</span>
          <span class="text-sky-300">{{ paramsStore.params.sampler }}</span>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150"
          :class="
            quickSnapSaved
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300'
          "
          title="快速保存当前提示词与参数为一版历史快照 (Ctrl+Shift+S)"
          aria-label="快速打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">{{ quickSnapSaved ? '已快照' : '打快照' }}</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#1E293B] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors duration-150 hover:border-emerald-500/50 hover:text-emerald-300"
          title="恢复 Illustrious 默认 ComfyUI 采样参数"
          aria-label="恢复默认参数"
          @click="paramsStore.resetToDefaults()"
        >
          <RotateCcw class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden lg:inline">恢复默认参数</span>
        </button>
      </template>

      <template v-else>
        <div
          class="hidden 2xl:flex items-center gap-2 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
        >
          <span>
            快照 <strong class="text-emerald-400">{{ workspace.snapshots.length }}</strong>
          </span>
          <span class="text-slate-600">|</span>
          <span>
            预设 <strong class="text-sky-300">{{ workspace.presets.length }}</strong>
          </span>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-[#22C55E] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-emerald-400"
          title="快速捕获当前工作区快照 (Ctrl+Shift+S)"
          aria-label="立即打快照"
          @click="handleQuickSnapshot"
        >
          <Check v-if="quickSnapSaved" class="h-3.5 w-3.5 shrink-0" />
          <Camera v-else class="h-3.5 w-3.5 shrink-0" />
          <span class="hidden sm:inline">{{ quickSnapSaved ? '已捕获' : '立即打快照' }}</span>
        </button>
      </template>

      <!-- Global Shortcuts & Theme Toggle -->
      <button
        type="button"
        class="hidden sm:inline-flex items-center justify-center rounded-md border border-slate-700/70 bg-[#1E293B] p-1.5 text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
        title="快捷键与高效操作指南 (?)"
        aria-label="快捷键指南"
        @click="app.openShortcutsModal()"
      >
        <Keyboard class="h-3.5 w-3.5 shrink-0" />
      </button>

      <button
        type="button"
        class="inline-flex items-center justify-center rounded-md border border-slate-700/70 bg-[#1E293B] p-1.5 text-slate-300 transition-colors duration-150 hover:border-emerald-500/60 hover:text-emerald-300"
        :title="app.theme === 'dark' ? '切换至明亮主题' : '切换至 OLED 暗色主题'"
        :aria-label="app.theme === 'dark' ? '切换至明亮主题' : '切换至 OLED 暗色主题'"
        @click="handleToggleTheme"
      >
        <Sun v-if="app.theme === 'dark'" class="h-3.5 w-3.5 shrink-0" />
        <Moon v-else class="h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  </header>
</template>
