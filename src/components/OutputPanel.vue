<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Copy,
  Check,
  Terminal,
  LayoutList,
  FileText,
  Split,
  Puzzle,
  ShieldCheck,
  Sparkles,
  VolumeX,
} from 'lucide-vue-next'
import type {
  ArtistPrefixMode,
  DynamicSyntaxMode,
  WeightSyntaxMode,
  ZoneId,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { copyToClipboard } from '@/utils/clipboard'
import { getZoneAccent } from '@/utils/zoneTheme'
import ClipTokenMeter from './ClipTokenMeter.vue'

const app = useAppStore()
const editor = useEditorStore()

const WEIGHT_SYNTAX_OPTIONS: Array<{ id: WeightSyntaxMode; label: string; title: string }> = [
  { id: 'comfy', label: '(t:w)', title: 'ComfyUI / WebUI / SwarmUI 数值权重：(tag:1.15)' },
  { id: 'invokeai', label: '(t)w', title: 'InvokeAI Compel 数值权重：(tag)1.15' },
  { id: 'nai-v4', label: 'w::', title: 'NovelAI v4 权重：1.15::tag::' },
  { id: 'nai-braces', label: '{}', title: 'NovelAI v3 花括号权重：{{tag}} / [[tag]]' },
  { id: 'none', label: '无权重', title: '纯文本不输出权重括号（Anima / Flux / SD3.5 / 纯文本 API）' },
]

const DYNAMIC_SYNTAX_OPTIONS: Array<{ id: DynamicSyntaxMode; label: string; title: string }> = [
  { id: 'braces', label: '{a|b}', title: 'ComfyUI / WebUI 动态抽卡：{a|b|c}' },
  { id: 'swarm-random', label: '<rand>', title: 'SwarmUI 随机宏：<random:a|b|c>' },
  { id: 'nai-bars', label: '||a|b||', title: 'NovelAI 动态抽卡：||a|b|c||' },
  { id: 'plain-first', label: '首项', title: '纯文本模式：直接输出首条活跃选项' },
]

const ARTIST_PREFIX_OPTIONS: Array<{ id: ArtistPrefixMode; label: string; title: string }> = [
  { id: 'none', label: '原样', title: '画师词条不附加前缀' },
  { id: 'at', label: '@画师', title: 'Anima 规范：画师词条使用 @ 前缀' },
  { id: 'artist_colon', label: 'artist:', title: 'NoobAI / NAI 规范：画师词条使用 artist: 前缀' },
]

const activeWeightSyntax = computed<WeightSyntaxMode>(
  () => editor.syntaxOptions.weightSyntax ?? 'comfy',
)

const activeDynamicSyntax = computed<DynamicSyntaxMode>(
  () => editor.syntaxOptions.dynamicSyntax ?? 'braces',
)

const activeArtistPrefix = computed<ArtistPrefixMode>(
  () => editor.syntaxOptions.artistPrefixMode ?? 'none',
)

const tokenMeterLabel = computed(() => {
  const spec = editor.profile.paramSpec
  if (spec.clipChunkSize === 75) return 'CLIP 75 / 150 / 225'
  return spec.tokenEncoderLabel ?? `Tokens (${spec.clipChunkSize})`
})

const outputTab = ref<'combined' | 'per_zone'>('combined')
const copiedKey = ref<string | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

async function handleCopy(key: string, text: string) {
  if (!text) return
  const ok = await copyToClipboard(text)
  if (!ok) return
  copiedKey.value = key
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    if (copiedKey.value === key) {
      copiedKey.value = null
    }
  }, 1800)
}

function getZoneOutput(zoneId: ZoneId): string {
  return editor.serializedOutput.zones[zoneId] ?? ''
}
</script>

<template>
  <aside
    class="flex h-full flex-col border-l border-slate-700/60 bg-[#131B2E] min-h-0"
    aria-label="ComfyUI 实时编译输出区"
  >
    <!-- Header -->
    <div class="shrink-0 border-b border-slate-700/50 bg-[#161F34] p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <Terminal class="h-4 w-4 text-emerald-400 shrink-0" />
          <h2 class="text-xs font-semibold text-slate-100 truncate">
            {{ editor.profile.shortName }} × {{ editor.client.shortName }}
          </h2>
          <span
            class="hidden xl:inline rounded border px-1.5 py-0.2 font-mono text-[9px] shrink-0"
            :class="
              app.modelClientCompatibility.status === 'uncommon'
                ? 'border-amber-500/45 bg-amber-500/12 text-amber-300'
                : 'border-slate-700/70 bg-[#0F172A]/80 text-slate-300'
            "
            :title="app.modelClientCompatibility.note"
          >
            {{ app.modelClientCompatibility.label }}
          </span>
        </div>

        <!-- Space / Underscore Switcher -->
        <div
          class="inline-flex rounded-md border border-slate-700/80 bg-[#0F172A] p-0.5 text-[11px]"
          role="group"
          aria-label="词条分隔格式切换"
        >
          <button
            type="button"
            class="rounded px-2 py-0.5 font-mono transition-colors"
            :class="
              editor.syntaxOptions.formatMode === 'space'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            "
            title="空格格式（Illustrious 推荐默认；颜文字下划线自动受保护）"
            @click="editor.setSyntaxOption('formatMode', 'space')"
          >
            空格
          </button>
          <button
            type="button"
            class="rounded px-2 py-0.5 font-mono transition-colors"
            :class="
              editor.syntaxOptions.formatMode === 'underscore'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            "
            title="下划线格式（原始 Danbooru 标签格式）"
            @click="editor.setSyntaxOption('formatMode', 'underscore')"
          >
            下划线
          </button>
        </div>
      </div>

      <!-- Extended Syntax Toggle Chips -->
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors"
          :class="
            editor.syntaxOptions.escapeParentheses
              ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-300'
              : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:text-slate-200'
          "
          title="自动将词条内括号转义为 \( \)，防止 ComfyUI 误解析为权重"
          @click="
            editor.setSyntaxOption(
              'escapeParentheses',
              !editor.syntaxOptions.escapeParentheses,
            )
          "
        >
          <ShieldCheck class="h-3 w-3 shrink-0" />
          <span class="font-mono">转义 \( \)</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors"
          :class="
            editor.syntaxOptions.enableBreak
              ? 'border-amber-500/45 bg-amber-500/12 text-amber-300'
              : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:text-slate-200'
          "
          title="启用或屏蔽 BREAK 扩展分段输出"
          @click="editor.setSyntaxOption('enableBreak', !editor.syntaxOptions.enableBreak)"
        >
          <Split class="h-3 w-3 shrink-0" />
          <span class="font-mono">BREAK</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors"
          :class="
            editor.syntaxOptions.enableLora
              ? 'border-cyan-500/45 bg-cyan-500/12 text-cyan-300'
              : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:text-slate-200'
          "
          title="启用或屏蔽 <lora:name:weight> 扩展语法输出"
          @click="editor.setSyntaxOption('enableLora', !editor.syntaxOptions.enableLora)"
        >
          <Puzzle class="h-3 w-3 shrink-0" />
          <span class="font-mono">LoRA</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors"
          :class="
            editor.syntaxOptions.simplifySingleDynamicOption
              ? 'border-violet-500/45 bg-violet-500/12 text-violet-300'
              : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:text-slate-200'
          "
          title="动态抽卡 {a|b} 仅剩 1 个活跃分支时自动去掉花括号"
          @click="
            editor.setSyntaxOption(
              'simplifySingleDynamicOption',
              !editor.syntaxOptions.simplifySingleDynamicOption,
            )
          "
        >
          <Sparkles class="h-3 w-3 shrink-0" />
          <span>单分支简写</span>
        </button>
      </div>

      <!-- Model × Client Dialect Quick Controls: Weight, Dynamic & Artist Prefix -->
      <div class="space-y-1.5 text-[10px]">
        <div
          class="inline-flex flex-wrap items-center rounded-md border border-slate-700/70 bg-[#0F172A] p-0.5"
          role="group"
          aria-label="权重输出方言"
        >
          <span class="px-1.5 text-slate-500">权重</span>
          <button
            v-for="opt in WEIGHT_SYNTAX_OPTIONS"
            :key="opt.id"
            type="button"
            :title="opt.title"
            class="rounded px-1.5 py-0.5 font-mono transition-colors"
            :class="
              activeWeightSyntax === opt.id
                ? 'bg-[#1E293B] text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            "
            @click="editor.setSyntaxOption('weightSyntax', opt.id)"
          >
            {{ opt.label }}
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div
            class="inline-flex items-center rounded-md border border-slate-700/70 bg-[#0F172A] p-0.5"
            role="group"
            aria-label="动态抽卡方言"
          >
            <span class="px-1.5 text-slate-500">抽卡</span>
            <button
              v-for="opt in DYNAMIC_SYNTAX_OPTIONS"
              :key="opt.id"
              type="button"
              :title="opt.title"
              class="rounded px-1.5 py-0.5 font-mono transition-colors"
              :class="
                activeDynamicSyntax === opt.id
                  ? 'bg-[#1E293B] text-sky-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              "
              @click="editor.setSyntaxOption('dynamicSyntax', opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>

          <div
            class="inline-flex items-center rounded-md border border-slate-700/70 bg-[#0F172A] p-0.5"
            role="group"
            aria-label="画师前缀规范"
          >
            <button
              v-for="opt in ARTIST_PREFIX_OPTIONS"
              :key="opt.id"
              type="button"
              :title="opt.title"
              class="rounded px-1.5 py-0.5 font-mono transition-colors"
              :class="
                activeArtistPrefix === opt.id
                  ? 'bg-[#1E293B] text-violet-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              "
              @click="editor.setSyntaxOption('artistPrefixMode', opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Output View Tabs -->
      <div class="grid grid-cols-2 gap-1 rounded-lg bg-[#0F172A] p-1 border border-slate-700/60">
        <button
          type="button"
          class="inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors"
          :class="
            outputTab === 'combined'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
              : 'text-slate-400 hover:text-slate-200'
          "
          @click="outputTab = 'combined'"
        >
          <FileText class="h-3.5 w-3.5 shrink-0" />
          <span>完整合并输出</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors"
          :class="
            outputTab === 'per_zone'
              ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
              : 'text-slate-400 hover:text-slate-200'
          "
          @click="outputTab = 'per_zone'"
        >
          <LayoutList class="h-3.5 w-3.5 shrink-0" />
          <span>单分区 (多 CLIP)</span>
        </button>
      </div>
    </div>

    <!-- Tab 1 / Tab 2 Animated Content Switch -->
    <Transition name="pc-tab-swap" mode="out-in">
      <!-- Tab 1: Combined Positive + Negative Output -->
      <div
        v-if="outputTab === 'combined'"
        key="combined"
        class="flex-1 overflow-y-auto pc-scroll p-3 space-y-3"
      >
      <!-- Positive Output Card -->
      <section class="rounded-xl border border-emerald-500/30 bg-[#1B2336] overflow-hidden">
        <div
          class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#172235] px-3 py-2"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
            <h3 class="text-xs font-semibold text-emerald-200 truncate">
              Positive Prompt
            </h3>
            <span class="font-mono text-[10px] text-slate-400 shrink-0">
              {{ editor.serializedOutput.positive.length }} chars
            </span>
          </div>

          <button
            type="button"
            :disabled="!editor.serializedOutput.positive"
            class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all duration-150 shrink-0"
            :class="
              copiedKey === 'positive'
                ? 'bg-emerald-400 text-slate-950 pc-accent-glow'
                : editor.serializedOutput.positive
                  ? 'bg-[#22C55E] text-[#0F172A] hover:bg-emerald-400'
                  : 'bg-slate-800 text-slate-500'
            "
            @click="handleCopy('positive', editor.serializedOutput.positive)"
          >
            <Check v-if="copiedKey === 'positive'" class="h-3.5 w-3.5" />
            <Copy v-else class="h-3.5 w-3.5" />
            <span>{{ copiedKey === 'positive' ? '已复制' : '复制正面' }}</span>
          </button>
        </div>

        <div class="p-3 space-y-2.5">
          <ClipTokenMeter
            :label="tokenMeterLabel"
            :estimate="editor.lintReport.positiveTokens"
            polarity="positive"
          />
          <pre
            v-if="editor.serializedOutput.positive"
            class="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-100 select-all border-t border-slate-700/40 pt-2"
          >{{ editor.serializedOutput.positive }}</pre>
          <p v-else class="font-mono text-xs text-slate-500 italic border-t border-slate-700/40 pt-2">
            // 尚未添加激活的正面提示词，可从左侧选词或点击顶部「起手模板」
          </p>
        </div>
      </section>

      <!-- Negative Output Card -->
      <section class="rounded-xl border border-red-500/30 bg-[#1B2336] overflow-hidden">
        <div
          class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#231926] px-3 py-2"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="h-2 w-2 rounded-full bg-red-400 shrink-0" />
            <h3 class="text-xs font-semibold text-red-200 truncate">
              {{ editor.client.negativeFieldLabel }}
            </h3>
            <span
              v-if="!editor.profile.supportsNegative"
              class="rounded border border-slate-600/60 bg-slate-800/80 px-1 py-0.2 text-[9px] text-slate-300 shrink-0"
            >
              默认无需
            </span>
            <span class="font-mono text-[10px] text-slate-400 shrink-0">
              {{ editor.serializedOutput.negative.length }} chars
            </span>
          </div>

          <button
            type="button"
            :disabled="!editor.serializedOutput.negative"
            class="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-all duration-150 shrink-0"
            :class="
              copiedKey === 'negative'
                ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                : editor.serializedOutput.negative
                  ? 'border-red-400/50 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                  : 'border-slate-700 bg-slate-800 text-slate-500'
            "
            @click="handleCopy('negative', editor.serializedOutput.negative)"
          >
            <Check v-if="copiedKey === 'negative'" class="h-3.5 w-3.5" />
            <Copy v-else class="h-3.5 w-3.5" />
            <span>{{ copiedKey === 'negative' ? '已复制' : '复制负面' }}</span>
          </button>
        </div>

        <div class="p-3 space-y-2.5">
          <ClipTokenMeter
            :label="tokenMeterLabel"
            :estimate="editor.lintReport.negativeTokens"
            polarity="negative"
          />
          <pre
            v-if="editor.serializedOutput.negative"
            class="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200 select-all border-t border-slate-700/40 pt-2"
          >{{ editor.serializedOutput.negative }}</pre>
          <p v-else class="font-mono text-xs text-slate-500 italic border-t border-slate-700/40 pt-2">
            // 尚未添加激活的负面提示词
          </p>
        </div>
      </section>

      <!-- Objective Model × Client Workflow Note -->
      <div
        class="rounded-lg border border-slate-700/50 bg-[#0F172A]/60 px-3 py-2 text-[11px] leading-relaxed text-slate-400 space-y-1"
      >
        <p>
          <strong class="text-slate-200 font-medium">{{ editor.profile.shortName }}：</strong>{{ editor.profile.guidanceHint }}
        </p>
        <p class="border-t border-slate-700/40 pt-1">
          <strong class="text-sky-300 font-medium">{{ editor.client.shortName }}：</strong>{{ app.modelClientCompatibility.note }}
        </p>
      </div>
    </div>

    <!-- Tab 2: Per-Zone Independent Copy (Multi-CLIP Workflow) -->
    <div v-else key="per_zone" class="flex-1 overflow-y-auto pc-scroll p-3 space-y-2.5">
      <p class="text-[11px] text-slate-400 px-0.5">
        适配多 <code class="font-mono text-slate-300">CLIP Text Encode</code> / 区域条件拼接工作流，可按当前排序逐分区独立复制（沿用 {{ editor.client.shortName }} 语法）：
      </p>

      <div
        v-for="zone in editor.orderedZoneDefs"
        :key="zone.id"
        class="rounded-lg border border-slate-700/60 bg-[#1B2336] overflow-hidden"
        :class="editor.doc.tracks[zone.id].muted ? 'opacity-60' : ''"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-slate-700/40 bg-[#171F31] px-2.5 py-1.5"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              :class="getZoneAccent(zone.accentToken).dot"
            />
            <span class="text-xs font-medium text-slate-200 truncate">
              {{ zone.label }}
            </span>
            <VolumeX
              v-if="editor.doc.tracks[zone.id].muted"
              class="h-3 w-3 text-amber-400 shrink-0"
            />
          </div>

          <button
            type="button"
            :disabled="!getZoneOutput(zone.id)"
            class="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors shrink-0"
            :class="
              copiedKey === `zone:${zone.id}`
                ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                : getZoneOutput(zone.id)
                  ? 'border-slate-600 bg-[#1E293B] text-slate-200 hover:border-emerald-400/70 hover:text-emerald-300'
                  : 'border-slate-800 bg-slate-900/60 text-slate-600'
            "
            @click="handleCopy(`zone:${zone.id}`, getZoneOutput(zone.id))"
          >
            <Check v-if="copiedKey === `zone:${zone.id}`" class="h-3 w-3" />
            <Copy v-else class="h-3 w-3" />
            <span>{{ copiedKey === `zone:${zone.id}` ? '已复制' : '复制本区' }}</span>
          </button>
        </div>

        <div class="px-2.5 py-2">
          <pre
            v-if="getZoneOutput(zone.id)"
            class="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-200 select-all"
          >{{ getZoneOutput(zone.id) }}</pre>
          <p v-else class="font-mono text-[11px] text-slate-500 italic">
            {{ editor.doc.tracks[zone.id].muted ? '// 整组已静音' : '// 空分区' }}
          </p>
        </div>
      </div>
      </div>
    </Transition>
  </aside>
</template>
