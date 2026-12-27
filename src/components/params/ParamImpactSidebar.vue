<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Copy,
  Check,
  Terminal,
  Eye,
  FileText,
  Braces,
  AlignJustify,
} from 'lucide-vue-next'
import type { ParamImpactKey, ParamsSummaryFormat } from '@/core'
import { useParamsStore } from '@/stores/params'
import { copyToClipboard } from '@/utils/clipboard'

const paramsStore = useParamsStore()

const summaryFormat = ref<ParamsSummaryFormat>('text')
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

const activeSummaryText = computed(() => {
  if (summaryFormat.value === 'comfy_json') return paramsStore.summaryJson
  if (summaryFormat.value === 'compact') return paramsStore.summaryCompact
  return paramsStore.summaryText
})

async function handleCopySummary() {
  const text = activeSummaryText.value
  if (!text) return
  const ok = await copyToClipboard(text)
  if (!ok) return
  copied.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copied.value = false
  }, 1800)
}

function cardAccentClass(key: ParamImpactKey): string {
  switch (key) {
    case 'resolution':
      return 'bg-emerald-400'
    case 'steps':
      return 'bg-teal-400'
    case 'cfg':
      return 'bg-sky-400'
    case 'sampler':
      return 'bg-violet-400'
    case 'scheduler':
      return 'bg-cyan-400'
    case 'denoise':
      return 'bg-amber-400'
    case 'sNoise':
      return 'bg-indigo-400'
  }
}
</script>

<template>
  <aside
    class="flex h-full flex-col border-l border-slate-700/60 bg-[#131B2E] min-h-0"
    aria-label="参数摘要复制与画面风格影响展示"
  >
    <!-- Top Fixed Section: Copyable ComfyUI Parameter Summary -->
    <div class="shrink-0 border-b border-slate-700/60 bg-[#161F34] p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <Terminal class="h-4 w-4 text-emerald-400 shrink-0" />
          <h2 class="text-xs font-semibold text-slate-100 truncate">
            ComfyUI 参数配置摘要
          </h2>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all duration-150 shrink-0"
          :class="
            copied
              ? 'bg-emerald-400 text-slate-950 pc-accent-glow'
              : 'bg-[#22C55E] text-[#0F172A] hover:bg-emerald-400'
          "
          @click="handleCopySummary"
        >
          <Check v-if="copied" class="h-3.5 w-3.5" />
          <Copy v-else class="h-3.5 w-3.5" />
          <span>{{ copied ? '已复制摘要' : '一键复制' }}</span>
        </button>
      </div>

      <!-- Format Switcher -->
      <div
        class="grid grid-cols-3 gap-1 rounded-lg border border-slate-700/60 bg-[#0F172A] p-1"
        role="tablist"
        aria-label="摘要输出格式"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="summaryFormat === 'text'"
          class="inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
          :class="
            summaryFormat === 'text'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="summaryFormat = 'text'"
        >
          <FileText class="h-3 w-3 shrink-0" />
          <span>文本</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="summaryFormat === 'comfy_json'"
          class="inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
          :class="
            summaryFormat === 'comfy_json'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="summaryFormat = 'comfy_json'"
        >
          <Braces class="h-3 w-3 shrink-0" />
          <span>JSON</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="summaryFormat === 'compact'"
          class="inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
          :class="
            summaryFormat === 'compact'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="summaryFormat = 'compact'"
        >
          <AlignJustify class="h-3 w-3 shrink-0" />
          <span>单行</span>
        </button>
      </div>

      <!-- Summary Monospace Preview -->
      <div class="rounded-lg border border-slate-700/65 bg-[#0F172A] p-2.5 max-h-40 overflow-y-auto pc-scroll">
        <pre class="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-200 select-all">{{ activeSummaryText }}</pre>
      </div>

      <!-- Objective Profile Chips -->
      <div
        v-if="paramsStore.impactReport && paramsStore.impactReport.objectiveTags.length > 0"
        class="flex flex-wrap gap-1.5"
      >
        <span
          v-for="tag in paramsStore.impactReport.objectiveTags"
          :key="tag"
          class="rounded border border-slate-700/70 bg-[#1B2336] px-2 py-0.5 text-[10px] text-slate-300"
        >
          {{ tag }}
        </span>
      </div>
    </div>

    <!-- Scrollable Visual Style Impact Cards -->
    <div class="flex-1 overflow-y-auto pc-scroll p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2 px-0.5">
        <div class="flex items-center gap-1.5">
          <Eye class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <h3 class="text-xs font-semibold text-slate-100">
            各项参数画面风格影响
          </h3>
        </div>
        <span class="text-[10px] text-slate-400">客观特性参考</span>
      </div>

      <template v-if="paramsStore.impactReport">
        <article
          v-for="card in paramsStore.impactReport.cards"
          :key="card.key"
          class="rounded-xl border border-slate-700/60 bg-[#1B2336] p-3 space-y-2"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="h-2 w-2 rounded-full shrink-0"
                :class="cardAccentClass(card.key)"
              />
              <div class="min-w-0">
                <h4 class="text-xs font-semibold text-slate-100 truncate">
                  {{ card.title }}
                </h4>
                <p class="font-mono text-[10px] text-slate-400 truncate">
                  {{ card.comfyField }}
                </p>
              </div>
            </div>

            <span
              class="rounded border border-slate-600/70 bg-[#0F172A] px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300 shrink-0"
            >
              {{ card.currentValueLabel }}
            </span>
          </div>

          <div class="text-[11px] font-medium text-slate-200">
            {{ card.bandLabel }}
          </div>

          <p class="text-[11px] leading-relaxed text-slate-300/90">
            {{ card.summary }}
          </p>

          <div v-if="card.traits.length > 0" class="space-y-1 pt-0.5">
            <div
              v-for="trait in card.traits"
              :key="trait.dimension"
              class="flex items-start gap-2 rounded-md bg-[#0F172A]/75 px-2 py-1 text-[11px]"
            >
              <span class="shrink-0 font-medium text-slate-400">
                {{ trait.dimension }}
              </span>
              <span class="text-slate-200 leading-snug">
                {{ trait.effect }}
              </span>
            </div>
          </div>
        </article>
      </template>

      <div
        v-else-if="paramsStore.error"
        class="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
      >
        {{ paramsStore.error }}
      </div>

      <div
        v-else
        class="rounded-xl border border-slate-700/60 bg-[#1B2336] p-4 text-center text-xs text-slate-400"
      >
        正在加载 ComfyUI 参数知识库...
      </div>
    </div>
  </aside>
</template>
