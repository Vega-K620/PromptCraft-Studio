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
} from 'lucide-vue-next'
import { useEditorStore } from '@/stores/editor'
import { useCatalogStore } from '@/stores/catalog'

const editor = useEditorStore()
const catalog = useCatalogStore()

const confirmClear = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

const allCollapsed = ref(false)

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
    class="h-13 shrink-0 border-b border-slate-700/60 bg-[#131B2E] px-4 flex items-center justify-between gap-3 select-none"
  >
    <!-- Left: Brand + Profile -->
    <div class="flex items-center gap-3 min-w-0">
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
          结构化分区编排 · 智能互斥词库 · ComfyUI 实时编译
        </p>
      </div>
    </div>

    <!-- Center: Workspace Navigation (Phase 2 active, Phase 3-5 reserved tabs) -->
    <nav
      aria-label="工作区模块导航"
      class="hidden lg:flex items-center gap-1 rounded-lg bg-[#0F172A] p-1 border border-slate-700/50"
    >
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md bg-[#1E293B] px-2.5 py-1 text-xs font-medium text-slate-100 border border-slate-600/60 shadow-xs"
      >
        <FileCode2 class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        <span>提示词编排</span>
      </button>
      <button
        type="button"
        disabled
        title="Phase 3 规划中：ComfyUI 生图参数影响向导与 1MP 像素桶"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500"
      >
        <SlidersHorizontal class="h-3.5 w-3.5 shrink-0" />
        <span>生图参数</span>
        <span class="font-mono text-[9px] rounded bg-slate-800 px-1 py-0.2 text-slate-500">
          P3
        </span>
      </button>
      <button
        type="button"
        disabled
        title="Phase 4–5 规划中：静态 Linter、预设/快照 Diff 与 PNG 反解析"
        class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-slate-500"
      >
        <History class="h-3.5 w-3.5 shrink-0" />
        <span>调试与快照</span>
        <span class="font-mono text-[9px] rounded bg-slate-800 px-1 py-0.2 text-slate-500">
          P4
        </span>
      </button>
    </nav>

    <!-- Right: Stats + Quick Workbench Actions -->
    <div class="flex items-center gap-2 shrink-0">
      <div
        class="hidden xl:flex items-center gap-2.5 rounded-md border border-slate-700/50 bg-[#0F172A]/80 px-2.5 py-1 text-[11px] text-slate-400 font-mono"
      >
        <span>
          词库 <strong class="text-slate-200">{{ catalog.danbooruIndex.length }}</strong>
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
        class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors duration-150 hover:bg-emerald-500/20 hover:text-emerald-200"
        title="载入一组标准 Illustrious 正负面起手词，快速体验选词、冲突与输出"
        @click="editor.loadStarterTemplate()"
      >
        <Sparkles class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden sm:inline">起手模板</span>
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
        title="折叠或展开全部分区"
        @click="handleToggleCollapseAll"
      >
        <ChevronsUpDown class="h-3.5 w-3.5 shrink-0" />
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-md border border-slate-700/70 bg-[#1E293B] px-2 py-1.5 text-xs text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-slate-100"
        title="恢复默认 8 大分区输出语序"
        @click="editor.resetZoneOrder()"
      >
        <RotateCcw class="h-3.5 w-3.5 shrink-0" />
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150"
        :class="
          confirmClear
            ? 'border-red-500 bg-red-500/20 text-red-200'
            : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:border-red-500/50 hover:text-red-300'
        "
        :title="confirmClear ? '再次点击确认清空全部已选词条' : '清空全部已选词条'"
        @click="handleClearClick"
      >
        <Trash2 class="h-3.5 w-3.5 shrink-0" />
        <span>{{ confirmClear ? '确认清空' : '清空' }}</span>
      </button>
    </div>
  </header>
</template>
