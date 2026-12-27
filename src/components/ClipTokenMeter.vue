<script setup lang="ts">
import { computed } from 'vue'
import type { ClipTokenEstimate } from '@/core'

const props = withDefaults(
  defineProps<{
    label: string
    estimate: ClipTokenEstimate
    polarity: 'positive' | 'negative'
    compact?: boolean
  }>(),
  {
    compact: false,
  },
)

const chunkSize = computed(() => props.estimate.chunkSize || 75)

const segments = computed(() => {
  const size = chunkSize.value
  const total = props.estimate.estimatedTokens
  const defs = [
    {
      index: 1,
      boundary: size,
      fillClass:
        props.polarity === 'positive' ? 'bg-emerald-400' : 'bg-rose-400',
    },
    {
      index: 2,
      boundary: size * 2,
      fillClass: 'bg-sky-400',
    },
    {
      index: 3,
      boundary: size * 3,
      fillClass: 'bg-amber-400',
    },
  ]

  return defs.map((seg, i) => {
    const start = i * size
    const used = Math.max(0, Math.min(size, total - start))
    const pct = Math.round((used / size) * 100)
    return {
      ...seg,
      used,
      pct,
    }
  })
})

const overflowTokens = computed(() =>
  Math.max(0, props.estimate.estimatedTokens - chunkSize.value * 3),
)

const statusTextColor = computed(() => {
  const total = props.estimate.estimatedTokens
  const size = chunkSize.value
  if (total === 0) return 'text-slate-500'
  if (total <= size) {
    return props.polarity === 'positive' ? 'text-emerald-300' : 'text-rose-300'
  }
  if (total <= size * 2) return 'text-sky-300'
  if (total <= size * 3) return 'text-amber-300'
  return 'text-red-300'
})

const tooltipText = computed(() => {
  const est = props.estimate
  if (est.estimatedTokens === 0) {
    return `${props.label}：当前 0 Tokens（CLIP 每块 ${est.chunkSize} Tokens）`
  }
  const breakdown = est.chunks
    .map((c) => `块 ${c.chunkIndex}: ${c.tokensUsed}/${c.chunkCapacity}`)
    .join(' · ')
  return `${props.label} CLIP 估算约 ${est.estimatedTokens} Tokens（共 ${est.chunkCount} 块，当前块剩余 ${est.remainingInCurrentChunk}）| ${breakdown}`
})
</script>

<template>
  <div
    class="min-w-0"
    :class="props.compact ? 'flex items-center gap-2' : 'space-y-1.5'"
    :title="tooltipText"
  >
    <!-- Compact single-row mode -->
    <template v-if="props.compact">
      <span class="font-mono text-[10px] font-medium text-slate-400 shrink-0">
        {{ props.label }}
      </span>
      <div class="flex items-center gap-0.5 w-20 sm:w-24 shrink-0">
        <div
          v-for="seg in segments"
          :key="seg.index"
          class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800 border border-slate-700/60"
        >
          <div
            class="h-full rounded-full transition-all duration-200"
            :class="seg.fillClass"
            :style="{ width: `${seg.pct}%` }"
          />
        </div>
      </div>
      <span
        class="font-mono text-[10px] tabular-nums shrink-0"
        :class="statusTextColor"
      >
        {{ props.estimate.estimatedTokens }}/{{
          Math.max(1, props.estimate.chunkCount) * chunkSize
        }}
      </span>
      <span
        v-if="overflowTokens > 0"
        class="rounded bg-red-500/20 border border-red-500/40 px-1 font-mono text-[9px] text-red-300 shrink-0"
      >
        +{{ overflowTokens }}
      </span>
    </template>

    <!-- Detailed segmented 75 / 150 / 225 bar mode -->
    <template v-else>
      <div class="flex items-center justify-between gap-2 text-[11px]">
        <div class="flex items-center gap-1.5 min-w-0">
          <span
            class="h-1.5 w-1.5 rounded-full shrink-0"
            :class="props.polarity === 'positive' ? 'bg-emerald-400' : 'bg-rose-400'"
          />
          <span class="font-medium text-slate-300 truncate">{{ props.label }}</span>
        </div>

        <div class="flex items-center gap-1.5 font-mono text-[10px] tabular-nums shrink-0">
          <span :class="statusTextColor" class="font-semibold">
            {{ props.estimate.estimatedTokens }} tok
          </span>
          <span class="text-slate-600">·</span>
          <span class="text-slate-400">
            {{ props.estimate.chunkCount }} 块
          </span>
          <span
            v-if="props.estimate.estimatedTokens > 0"
            class="hidden sm:inline text-slate-500"
          >
            (余 {{ props.estimate.remainingInCurrentChunk }})
          </span>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1">
        <div v-for="seg in segments" :key="seg.index" class="space-y-0.5">
          <div
            class="h-2 w-full overflow-hidden rounded-full bg-[#0F172A] border border-slate-700/70"
          >
            <div
              class="h-full rounded-full transition-all duration-200"
              :class="seg.fillClass"
              :style="{ width: `${seg.pct}%` }"
            />
          </div>
          <div class="flex items-center justify-between font-mono text-[9px] text-slate-500">
            <span>{{ seg.used }}/{{ chunkSize }}</span>
            <span>{{ seg.boundary }}</span>
          </div>
        </div>
      </div>

      <div
        v-if="overflowTokens > 0"
        class="flex items-center justify-between rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] text-red-300"
      >
        <span>超出 3 块 ({{ chunkSize * 3 }} Tokens) 边界</span>
        <span>+{{ overflowTokens }} tok (共 {{ props.estimate.chunkCount }} 块)</span>
      </div>
    </template>
  </div>
</template>
