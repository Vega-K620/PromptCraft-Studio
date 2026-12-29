<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Maximize2,
  ArrowLeftRight,
  Minus,
  Plus,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Grid2x2,
  Info,
  TrendingDown,
  TrendingUp,
} from 'lucide-vue-next'
import { useParamsStore } from '@/stores/params'
import CollapseTransition from '@/components/common/CollapseTransition.vue'

const paramsStore = useParamsStore()

const showHighResPresets = ref(false)
const customRatioW = ref<number>(16)
const customRatioH = ref<number>(10)

const metrics = computed(() => paramsStore.resolutionMetrics)

const standardPresets = computed(() =>
  paramsStore.activeAspectPresets.filter((p) => p.tier === 'standard_1mp'),
)

const highResPresets = computed(() =>
  paramsStore.activeAspectPresets.filter((p) => p.tier === 'highres_ref'),
)

const targetMpLabel = computed(() => {
  const mp = paramsStore.pixelBudget.targetPixels / 1_000_000
  return mp < 0.5 ? `~${mp.toFixed(2)}MP` : `~${mp.toFixed(1).replace(/\.0$/, '')}MP`
})

const pixelStep = computed(() => paramsStore.pixelBudget.pixelStep)

const targetBaseSide = computed(() =>
  Math.round(Math.sqrt(paramsStore.pixelBudget.targetPixels)),
)

const targetMpExact = computed(() =>
  (paramsStore.pixelBudget.targetPixels / 1_000_000).toFixed(2),
)

const activePresets = computed(() =>
  showHighResPresets.value ? highResPresets.value : standardPresets.value,
)

// Visual scaled aspect box dimensions inside a 140x140 preview frame
const previewBoxStyle = computed(() => {
  const maxBox = 112
  const w = metrics.value.width
  const h = metrics.value.height
  const scale = Math.min(maxBox / w, maxBox / h)
  return {
    width: `${Math.max(28, Math.round(w * scale))}px`,
    height: `${Math.max(28, Math.round(h * scale))}px`,
  }
})

// Pixel ratio meter bar width (capped at 100% for visual gauge where 50% = 1.0 MP)
const pixelGaugePercent = computed(() => {
  const ratio = metrics.value.pixelRatio
  // Map 0..2.0 MP ratio to 0..100%
  return Math.min(100, Math.max(4, Math.round((ratio / 2) * 100)))
})

const deviationText = computed(() => {
  const d = metrics.value.deviationPercent
  return d >= 0 ? `+${d.toFixed(1)}%` : `${d.toFixed(1)}%`
})

const tierBadge = computed(() => {
  switch (metrics.value.tier) {
    case 'optimal_1mp':
      return {
        label: `标准 ${targetMpLabel.value} 训练桶`,
        className: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300',
      }
    case 'below_1mp':
      return {
        label: `低于 ${targetMpLabel.value} (轻量档)`,
        className: 'border-sky-500/40 bg-sky-500/12 text-sky-300',
      }
    case 'above_1mp':
      return {
        label: '高像素扩展档',
        className: 'border-amber-500/40 bg-amber-500/12 text-amber-300',
      }
    default:
      return {
        label: '高分参考 / 二阶段尺度',
        className: 'border-violet-500/40 bg-violet-500/12 text-violet-300',
      }
  }
})

function isPresetActive(width: number, height: number): boolean {
  return paramsStore.params.width === width && paramsStore.params.height === height
}

function handleWidthInput(event: Event) {
  const raw = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(raw) && raw > 0) {
    paramsStore.setResolution(raw, paramsStore.params.height, false)
  }
}

function handleHeightInput(event: Event) {
  const raw = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(raw) && raw > 0) {
    paramsStore.setResolution(paramsStore.params.width, raw, false)
  }
}

function handleSnapBoth() {
  paramsStore.setResolution(paramsStore.params.width, paramsStore.params.height, true)
}

function handleApplyCustomRatio() {
  if (customRatioW.value > 0 && customRatioH.value > 0) {
    paramsStore.applyCustomRatio(customRatioW.value, customRatioH.value)
  }
}
</script>

<template>
  <section
    class="rounded-xl border border-slate-700/65 bg-[#1B2336] overflow-hidden"
    aria-label="Illustrious 1MP 画幅比例与像素桶计算器"
  >
    <!-- Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 bg-[#172033] px-4 py-2.5"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Maximize2 class="h-4 w-4 text-emerald-400 shrink-0" />
        <h3 class="text-xs font-semibold text-slate-100">
          {{ paramsStore.profile.shortName }} {{ targetMpLabel }} 画幅与像素桶计算器
        </h3>
        <span
          class="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
          :class="tierBadge.className"
        >
          {{ tierBadge.label }}
        </span>
      </div>

      <!-- Preset Tier Switcher -->
      <div
        class="inline-flex rounded-md border border-slate-700/70 bg-[#0F172A] p-0.5 text-[11px]"
        role="group"
        aria-label="分辨率档位切换"
      >
        <button
          type="button"
          class="rounded px-2 py-0.5 font-medium transition-colors"
          :class="
            !showHighResPresets
              ? 'bg-emerald-500 text-slate-950 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          "
          @click="showHighResPresets = false"
        >
          标准 {{ targetMpLabel }} 桶
        </button>
        <button
          type="button"
          class="rounded px-2 py-0.5 font-medium transition-colors"
          :class="
            showHighResPresets
              ? 'bg-violet-500 text-slate-950 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          "
          :title="`1.25×–1.5× 边长高分辨率（${pixelStep}px 对齐），主要供二阶段 Hires.fix / 放大重绘使用`"
          @click="showHighResPresets = true"
        >
          高分参考档
        </button>
      </div>
    </div>

    <div class="p-4 space-y-4">
      <!-- Top Row: Visual Preview Canvas + Controls -->
      <div class="grid grid-cols-1 md:grid-cols-[156px_minmax(0,1fr)] gap-4 items-center">
        <!-- Proportional Canvas Preview -->
        <div
          class="relative flex h-36 w-full md:w-[156px] flex-col items-center justify-center rounded-xl border border-slate-700/70 bg-[#0F172A] p-2"
        >
          <div
            class="relative flex flex-col items-center justify-center rounded-md border-2 border-emerald-400/75 bg-emerald-500/10 transition-all duration-200"
            :style="previewBoxStyle"
          >
            <!-- Subtle rule-of-thirds / crosshair lines -->
            <span
              class="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-emerald-400/20"
            />
            <span
              class="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-emerald-400/20"
            />
            <span class="relative font-mono text-[11px] font-bold text-emerald-200">
              {{ metrics.friendlyRatio }}
            </span>
            <span class="relative font-mono text-[9px] text-slate-300/85">
              {{ metrics.width }}×{{ metrics.height }}
            </span>
          </div>
          <span class="mt-1.5 font-mono text-[10px] text-slate-400">
            {{
              metrics.orientation === 'portrait'
                ? '竖幅 Portrait'
                : metrics.orientation === 'landscape'
                  ? '横幅 Landscape'
                  : '正方 Square'
            }}
          </span>
        </div>

        <!-- Dimensions 64px Step Controls + Objective Metrics -->
        <div class="space-y-3 min-w-0">
          <!-- Width / Swap / Height Controls -->
          <div class="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-end">
            <!-- Width -->
            <div>
              <label
                for="pc-param-width"
                class="mb-1 flex items-center justify-between text-[11px] text-slate-400"
              >
                <span>宽度 Width (px)</span>
                <span class="font-mono text-[10px] text-slate-500">步进 {{ pixelStep }}px</span>
              </label>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="flex h-9 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#1E293B] text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-300"
                  :title="`宽度 -${pixelStep}px`"
                  aria-label="宽度减少 64 像素"
                  @click="paramsStore.stepResolution('width', -1)"
                >
                  <Minus class="h-3.5 w-3.5" />
                </button>
                <input
                  id="pc-param-width"
                  type="number"
                  :value="paramsStore.params.width"
                  :min="paramsStore.pixelBudget.minResolution"
                  :max="paramsStore.pixelBudget.maxResolution"
                  :step="paramsStore.pixelBudget.pixelStep"
                  class="h-9 w-full min-w-0 rounded-md border border-slate-700 bg-[#0F172A] px-2.5 text-center font-mono text-xs font-semibold text-slate-100 focus:border-emerald-500"
                  @change="handleWidthInput"
                />
                <button
                  type="button"
                  class="flex h-9 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#1E293B] text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-300"
                  :title="`宽度 +${pixelStep}px`"
                  aria-label="宽度增加 64 像素"
                  @click="paramsStore.stepResolution('width', 1)"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <!-- Swap Orientation Button -->
            <button
              type="button"
              class="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-600/80 bg-[#1E293B] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-400/70 hover:text-emerald-300"
              title="一键翻转横竖屏（宽高互换）"
              @click="paramsStore.swapDimensions()"
            >
              <ArrowLeftRight class="h-3.5 w-3.5 shrink-0" />
              <span class="sm:hidden">宽高互换</span>
            </button>

            <!-- Height -->
            <div>
              <label
                for="pc-param-height"
                class="mb-1 flex items-center justify-between text-[11px] text-slate-400"
              >
                <span>高度 Height (px)</span>
                <span class="font-mono text-[10px] text-slate-500">步进 {{ pixelStep }}px</span>
              </label>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="flex h-9 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#1E293B] text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-300"
                  :title="`高度 -${pixelStep}px`"
                  aria-label="高度减少 64 像素"
                  @click="paramsStore.stepResolution('height', -1)"
                >
                  <Minus class="h-3.5 w-3.5" />
                </button>
                <input
                  id="pc-param-height"
                  type="number"
                  :value="paramsStore.params.height"
                  :min="paramsStore.pixelBudget.minResolution"
                  :max="paramsStore.pixelBudget.maxResolution"
                  :step="paramsStore.pixelBudget.pixelStep"
                  class="h-9 w-full min-w-0 rounded-md border border-slate-700 bg-[#0F172A] px-2.5 text-center font-mono text-xs font-semibold text-slate-100 focus:border-emerald-500"
                  @change="handleHeightInput"
                />
                <button
                  type="button"
                  class="flex h-9 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#1E293B] text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-300"
                  :title="`高度 +${pixelStep}px`"
                  aria-label="高度增加 64 像素"
                  @click="paramsStore.stepResolution('height', 1)"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- Objective Pixel Budget Readout & Gauge -->
          <div class="rounded-lg border border-slate-700/55 bg-[#0F172A]/85 p-2.5 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div class="flex items-center gap-2 font-mono text-slate-200">
                <span>
                  总像素
                  <strong class="text-slate-50">
                    {{ metrics.totalPixels.toLocaleString('en-US') }}
                  </strong>
                  px
                </span>
                <span class="text-slate-600">|</span>
                <span>
                  <strong class="text-emerald-300">{{ metrics.megapixels.toFixed(2) }} MP</strong>
                  <span class="text-slate-400"> ({{ deviationText }} vs {{ targetMpLabel }} 基准)</span>
                </span>
              </div>

              <div class="flex items-center gap-1.5">
                <span
                  v-if="metrics.isStepAligned"
                  class="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400"
                >
                  <CheckCircle2 class="h-3 w-3 shrink-0" />
                  <span>{{ pixelStep }}px 已对齐</span>
                </span>
                <button
                  v-else
                  type="button"
                  class="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] text-amber-300 hover:bg-amber-500/20"
                  @click="handleSnapBoth"
                >
                  <AlertCircle class="h-3 w-3 shrink-0" />
                  <span>一键对齐 {{ pixelStep }}px</span>
                </button>
              </div>
            </div>

            <!-- Visual 0 -> 1MP -> 2MP Scale Bar -->
            <div class="space-y-1">
              <div class="relative h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <!-- Optimal ~1MP band indicator (0.85..1.18 out of 2.0 => 42.5%..59%) -->
                <div
                  class="absolute inset-y-0 bg-emerald-500/20 border-x border-emerald-400/45"
                  style="left: 42.5%; width: 16.5%"
                  title="Illustrious ~1MP 标准训练区间 (0.85–1.18 MP)"
                />
                <div
                  class="h-full rounded-full transition-all duration-200"
                  :class="
                    metrics.tier === 'optimal_1mp'
                      ? 'bg-emerald-400'
                      : metrics.tier === 'highres'
                        ? 'bg-violet-400'
                        : metrics.tier === 'above_1mp'
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                  "
                  :style="{ width: `${pixelGaugePercent}%` }"
                />
              </div>
              <div class="flex justify-between font-mono text-[9px] text-slate-500">
                <span>0 MP</span>
                <span class="text-emerald-400/80">{{ targetMpExact }} MP ({{ targetBaseSide }}²)</span>
                <span>{{ (Number(targetMpExact) * 2).toFixed(2) }} MP+</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Preset Aspect Ratio Pills -->
      <div class="space-y-2">
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span class="inline-flex items-center gap-1.5 font-medium text-slate-300">
            <Grid2x2 class="h-3.5 w-3.5 text-slate-400" />
            <span>{{ showHighResPresets ? `高分参考档位 (${paramsStore.pixelBudget.pixelStep}px 对齐)` : `${paramsStore.profile.shortName} ${targetMpLabel} 常用比例桶` }}</span>
          </span>
          <span class="font-mono text-[10px] text-slate-500">
            精确比例 {{ metrics.exactRatio }} ({{ metrics.decimalRatio }})
          </span>
        </div>

        <CollapseTransition :enter-duration="195" :leave-duration="160">
          <div v-if="showHighResPresets">
            <div
              class="flex items-start gap-2 rounded-lg border border-violet-500/30 bg-violet-500/8 px-2.5 py-2 text-[11px] leading-relaxed text-slate-300"
            >
              <Info class="h-3.5 w-3.5 text-violet-300 shrink-0 mt-0.5" />
              <span>
                <strong class="text-violet-200 font-medium">高分参考档</strong>为原生 ~1MP 桶的 1.25×–1.5× 边长放大尺寸（64px 对齐），主要用作 ComfyUI 二阶段 Hires.fix / 放大重绘（搭配中低 denoise 0.35–0.50）的目标分辨率；若直接纯文生图 (denoise 1.0) 使用 >1.7MP 较易出现构图元素重复。
              </span>
            </div>
          </div>
        </CollapseTransition>

        <Transition name="pc-tab-swap" mode="out-in">
          <div
            :key="showHighResPresets ? 'highres' : 'standard'"
            class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-1.5"
          >
            <button
              v-for="preset in activePresets"
              :key="preset.id"
              type="button"
              class="flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors duration-150"
              :class="
                isPresetActive(preset.width, preset.height)
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700/70 bg-[#151D2F] text-slate-300 hover:border-slate-500 hover:bg-[#1E293B]'
              "
              :title="preset.framingNote"
              @click="paramsStore.applyAspectPreset(preset.id)"
            >
              <div class="flex w-full items-center justify-between gap-1">
                <span class="text-xs font-semibold truncate">{{ preset.ratioLabel }}</span>
                <span class="font-mono text-[10px] text-slate-400">
                  {{ ((preset.width * preset.height) / 1_000_000).toFixed(2) }}M
                </span>
              </div>
              <span class="mt-0.5 font-mono text-[10px] text-slate-400">
                {{ preset.width }}×{{ preset.height }}
              </span>
            </button>
          </div>
        </Transition>
      </div>

      <!-- Custom Aspect Ratio to ~1MP 64px Bucket Calculator -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/50 bg-[#131B2E] px-3 py-2"
      >
        <div class="flex items-center gap-1.5 text-[11px] text-slate-300">
          <Calculator class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>任意比例换算 {{ targetMpLabel }} ({{ pixelStep }}px 对齐)：</span>
        </div>

        <div class="flex items-center gap-1.5">
          <label class="sr-only" for="pc-custom-ratio-w">自定义宽度比</label>
          <input
            id="pc-custom-ratio-w"
            v-model.number="customRatioW"
            type="number"
            min="1"
            max="50"
            step="0.5"
            class="h-7 w-14 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs text-slate-100"
          />
          <span class="font-mono text-xs text-slate-400">:</span>
          <label class="sr-only" for="pc-custom-ratio-h">自定义高度比</label>
          <input
            id="pc-custom-ratio-h"
            v-model.number="customRatioH"
            type="number"
            min="1"
            max="50"
            step="0.5"
            class="h-7 w-14 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs text-slate-100"
          />
          <button
            type="button"
            class="inline-flex h-7 items-center gap-1 rounded border border-emerald-500/45 bg-emerald-500/15 px-2.5 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
            @click="handleApplyCustomRatio"
          >
            计算并应用
          </button>
        </div>
      </div>

      <!-- Concise Low vs. High Resolution Style Tendency -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2 rounded-lg bg-[#0F172A]/75 px-3 py-2 text-[11px] leading-snug">
        <div class="flex items-start gap-1.5 text-slate-300">
          <TrendingDown class="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
          <span><strong class="text-sky-300 font-medium">拉低 (&lt;1MP)：</strong>大色块更概括、偏草图轻快，细节自动简化、推理更快</span>
        </div>
        <div class="flex items-start gap-1.5 text-slate-300">
          <TrendingUp class="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span><strong class="text-amber-300 font-medium">拉高 (&gt;1MP)：</strong>线稿与发丝/服饰微纹理更细腻，过高直出易出现元素重复</span>
        </div>
      </div>
    </div>
  </section>
</template>
