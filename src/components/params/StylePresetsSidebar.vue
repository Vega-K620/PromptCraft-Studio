<script setup lang="ts">
import { computed, ref } from 'vue'
import { Palette, Check, Sparkles, Sliders, Maximize2 } from 'lucide-vue-next'
import type { StylePresetCategory } from '@/core'
import { useParamsStore } from '@/stores/params'

const paramsStore = useParamsStore()

const activeCategory = ref<'all' | StylePresetCategory>('all')

const categoryTabs: Array<{ id: 'all' | StylePresetCategory; label: string }> = [
  { id: 'all', label: '全部套餐' },
  { id: 'txt2img', label: '文生图画风' },
  { id: 'debug', label: '调词探索' },
  { id: 'hires', label: '二阶段放大' },
]

const filteredPresets = computed(() => {
  const list = paramsStore.activeStylePresets
  if (activeCategory.value === 'all') return list
  return list.filter((p) => p.category === activeCategory.value)
})

function categoryBadgeLabel(cat: StylePresetCategory): string {
  if (cat === 'txt2img') return '文生图'
  if (cat === 'hires') return '高清参考'
  return '调词对比'
}

function categoryBadgeClass(cat: StylePresetCategory): string {
  if (cat === 'txt2img') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
  }
  if (cat === 'hires') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-300'
  }
  return 'border-sky-500/35 bg-sky-500/10 text-sky-300'
}
</script>

<template>
  <aside
    class="flex h-full flex-col border-r border-slate-700/60 bg-[#131B2E] min-h-0"
    aria-label="Illustrious 画风参数推荐套餐"
  >
    <!-- Header -->
    <div class="shrink-0 border-b border-slate-700/50 bg-[#161F34] p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <Palette class="h-4 w-4 text-emerald-400 shrink-0" />
          <h2 class="text-xs font-semibold text-slate-100 truncate">
            {{ paramsStore.profile.shortName }} 画风推荐套餐
          </h2>
        </div>
        <span class="font-mono text-[10px] text-slate-400 shrink-0">
          {{ filteredPresets.length }} 套
        </span>
      </div>

      <p class="text-[11px] leading-relaxed text-slate-400">
        点击一键套用对应 ComfyUI 采样参数组合，仅呈现客观画面风格倾向，可随时微调。
      </p>

      <!-- Category Filter -->
      <div
        class="grid grid-cols-4 gap-1 rounded-lg border border-slate-700/60 bg-[#0F172A] p-1"
        role="tablist"
        aria-label="套餐类型筛选"
      >
        <button
          v-for="tab in categoryTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeCategory === tab.id"
          class="rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors truncate"
          :class="
            activeCategory === tab.id
              ? 'bg-[#1E293B] text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="activeCategory = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- Preset List -->
    <div class="flex-1 overflow-y-auto pc-scroll p-3">
      <TransitionGroup name="pc-card-list" tag="div" class="space-y-2.5">
        <article
          v-for="preset in filteredPresets"
        :key="preset.id"
        class="group rounded-xl border p-3 transition-all duration-150 cursor-pointer"
        :class="
          paramsStore.matchedPreset?.id === preset.id
            ? 'border-emerald-500/60 bg-[#1B2A38] pc-accent-glow'
            : 'border-slate-700/65 bg-[#1B2336] hover:border-slate-500 hover:bg-[#1E2840]'
        "
        role="button"
        tabindex="0"
        :aria-pressed="paramsStore.matchedPreset?.id === preset.id"
        @click="paramsStore.applyStylePresetById(preset.id)"
        @keydown.enter.prevent="paramsStore.applyStylePresetById(preset.id)"
        @keydown.space.prevent="paramsStore.applyStylePresetById(preset.id)"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <h3 class="text-xs font-semibold text-slate-100 leading-snug">
                {{ preset.name }}
              </h3>
            </div>
            <p class="mt-0.5 text-[11px] text-slate-400">
              {{ preset.tagline }}
            </p>
          </div>

          <span
            class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium shrink-0"
            :class="
              paramsStore.matchedPreset?.id === preset.id
                ? 'border-emerald-400/60 bg-emerald-500 text-slate-950 font-semibold'
                : categoryBadgeClass(preset.category)
            "
          >
            <Check v-if="paramsStore.matchedPreset?.id === preset.id" class="h-3 w-3" />
            <span>
              {{
                paramsStore.matchedPreset?.id === preset.id
                  ? '当前生效'
                  : categoryBadgeLabel(preset.category)
              }}
            </span>
          </span>
        </div>

        <!-- Objective Style Description -->
        <p class="mt-2 text-[11px] leading-relaxed text-slate-300/90">
          {{ preset.objectiveProfile }}
        </p>

        <!-- Key Params Pill Strip -->
        <div
          class="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/50 bg-[#0F172A]/85 px-2 py-1.5 font-mono text-[10px] text-slate-300"
        >
          <span class="inline-flex items-center gap-1 text-emerald-300">
            <Maximize2 class="h-2.5 w-2.5 shrink-0" />
            {{ preset.params.width }}×{{ preset.params.height }}
          </span>
          <span class="text-slate-600">·</span>
          <span>{{ preset.params.steps }}s</span>
          <span class="text-slate-600">·</span>
          <span>CFG {{ preset.params.cfg.toFixed(1) }}</span>
          <span class="text-slate-600">·</span>
          <span class="text-sky-300">{{ preset.params.sampler }}</span>
          <span class="text-slate-600">/</span>
          <span class="text-violet-300">{{ preset.params.scheduler }}</span>
          <template v-if="preset.params.denoise < 1">
            <span class="text-slate-600">·</span>
            <span class="text-amber-300">denoise {{ preset.params.denoise.toFixed(2) }}</span>
          </template>
          <template v-if="preset.params.sNoise !== 1">
            <span class="text-slate-600">·</span>
            <span class="text-cyan-300">s_noise {{ preset.params.sNoise.toFixed(2) }}</span>
          </template>
        </div>

        <!-- Feature Tags + Apply Action Hint -->
        <div class="mt-2 flex items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1">
            <span
              v-for="tag in preset.tags"
              :key="tag"
              class="rounded bg-[#272F42] px-1.5 py-0.5 text-[10px] text-slate-300"
            >
              {{ tag }}
            </span>
          </div>

          <span
            class="inline-flex items-center gap-1 text-[11px] font-medium shrink-0 transition-colors"
            :class="
              paramsStore.matchedPreset?.id === preset.id
                ? 'text-emerald-400'
                : 'text-slate-400 group-hover:text-emerald-300'
            "
          >
            <Sparkles v-if="paramsStore.matchedPreset?.id === preset.id" class="h-3 w-3" />
            <Sliders v-else class="h-3 w-3" />
            <span>{{ paramsStore.matchedPreset?.id === preset.id ? '已套用' : '套用' }}</span>
          </span>
        </div>
        </article>
      </TransitionGroup>
    </div>
  </aside>
</template>
