<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Keyboard, X, ImageUp } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { getFocusableElements, trapFocusKeydown } from '@/utils/focusTrap'

const app = useAppStore()
const dialogRef = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null

const shortcuts = [
  { keys: ['Ctrl', 'K'], alt: ['/'], desc: '聚焦左侧全局中英词库搜索框' },
  { keys: ['Ctrl', 'I'], alt: [], desc: '打开「导入 PNG 元数据 / 外部文本拆块」向导' },
  { keys: ['Ctrl', 'Shift', 'S'], alt: [], desc: '快速捕获当前提示词与参数为一版历史快照' },
  { keys: ['Alt', '1'], alt: [], desc: '切换至「提示词编排」视图' },
  { keys: ['Alt', '2'], alt: [], desc: '切换至「生图参数」视觉向导视图' },
  { keys: ['Alt', '3'], alt: [], desc: '切换至「调试与快照」视图' },
  { keys: ['?'], alt: [], desc: '打开 / 关闭本快捷键指南弹窗' },
  { keys: ['Esc'], alt: [], desc: '关闭当前弹窗，或在搜索框内清空检索词' },
]

watch(
  () => app.shortcutsModalOpen,
  async (open) => {
    if (open) {
      previouslyFocused =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      await nextTick()
      if (dialogRef.value) {
        const focusables = getFocusableElements(dialogRef.value)
        if (focusables.length > 0) {
          focusables[0]!.focus()
        } else {
          dialogRef.value.focus()
        }
      }
    } else if (previouslyFocused) {
      const target = previouslyFocused
      previouslyFocused = null
      await nextTick()
      if (document.contains(target)) {
        target.focus()
      }
    }
  },
  { immediate: true },
)

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    app.closeShortcutsModal()
    return
  }
  trapFocusKeydown(event, dialogRef.value)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="pc-modal" appear>
      <div
        v-if="app.shortcutsModalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        @mousedown.self="app.closeShortcutsModal()"
      >
      <div
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        tabindex="-1"
        class="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700/80 bg-[#131B2E] text-slate-100 shadow-2xl"
        @keydown="handleKeydown"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-slate-700/70 bg-[#161F34] px-4 py-3"
        >
          <div class="flex items-center gap-2">
            <div
              class="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-400"
            >
              <Keyboard class="h-4 w-4" />
            </div>
            <h2 id="shortcuts-modal-title" class="text-sm font-semibold text-slate-50">
              工作台快捷键与高效操作
            </h2>
          </div>

          <button
            type="button"
            class="rounded-lg border border-slate-700/70 bg-[#1E293B] p-1 text-slate-400 hover:border-slate-500 hover:text-slate-100"
            aria-label="关闭快捷键弹窗"
            @click="app.closeShortcutsModal()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="p-4 space-y-3">
          <ul class="divide-y divide-slate-800/80 rounded-xl border border-slate-700/60 bg-[#0F172A]/75">
            <li
              v-for="item in shortcuts"
              :key="item.desc"
              class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
            >
              <span class="text-slate-200">{{ item.desc }}</span>
              <div class="flex items-center gap-1 shrink-0 font-mono text-[11px]">
                <template v-for="(k, idx) in item.keys" :key="k">
                  <span v-if="idx > 0" class="text-slate-500">+</span>
                  <kbd
                    class="rounded border border-slate-600/80 bg-[#1E293B] px-1.5 py-0.5 text-slate-200"
                  >
                    {{ k }}
                  </kbd>
                </template>
                <template v-if="item.alt.length > 0">
                  <span class="mx-0.5 text-slate-500">或</span>
                  <kbd
                    v-for="ak in item.alt"
                    :key="ak"
                    class="rounded border border-slate-600/80 bg-[#1E293B] px-1.5 py-0.5 text-slate-200"
                  >
                    {{ ak }}
                  </kbd>
                </template>
              </div>
            </li>
          </ul>

          <div
            class="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"
          >
            <ImageUp class="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
            <p class="leading-relaxed">
              提示：在任意视图下，直接将 ComfyUI 生成的 <code class="font-mono">.png</code> 图片拖入浏览器窗口，即可自动唤起反解析向导并还原词条与参数。macOS 用户可用 <kbd class="font-mono">⌘</kbd> 替代 <kbd class="font-mono">Ctrl</kbd>。
            </p>
          </div>
        </div>
      </div>
      </div>
    </Transition>
  </Teleport>
</template>
