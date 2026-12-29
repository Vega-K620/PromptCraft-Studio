<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  SlidersHorizontal,
  Gauge,
  Compass,
  Cpu,
  Activity,
  Waves,
  StickyNote,
  Search,
  X,
  TrendingDown,
  TrendingUp,
  Copy,
  Check,
} from 'lucide-vue-next'
import {
  getClientSamplerDisplayName,
  getClientSchedulerDisplayName,
  type ComfySamplerName,
  type ComfySchedulerName,
  type SamplerGroup,
} from '@/core'
import { useParamsStore } from '@/stores/params'
import { copyToClipboard } from '@/utils/clipboard'

const paramsStore = useParamsStore()

const samplers = computed(() => paramsStore.knowledgeBase?.samplers ?? [])
const schedulers = computed(() => paramsStore.knowledgeBase?.schedulers ?? [])
const activeSampler = computed(() =>
  samplers.value.find((s) => s.name === paramsStore.params.sampler),
)
const activeScheduler = computed(() =>
  schedulers.value.find((sc) => sc.name === paramsStore.params.scheduler),
)
const activeClientSamplerAlias = computed(() =>
  getClientSamplerDisplayName(paramsStore.client, paramsStore.params.sampler),
)
const activeClientSchedulerAlias = computed(() =>
  getClientSchedulerDisplayName(paramsStore.client, paramsStore.params.scheduler),
)
const clientNamingBadge = computed(() => {
  if (paramsStore.client.paramNamingStyle === 'webui') {
    return '已同步标注 WebUI / Forge 下拉名称'
  }
  if (paramsStore.client.paramNamingStyle === 'novelai') {
    return 'NovelAI Prompt Guidance 参数参考'
  }
  return `对齐 ${paramsStore.client.shortName} 原生采样字段`
})

const copiedParams = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

async function handleCopyParams() {
  const ok = await copyToClipboard(paramsStore.summaryText)
  if (!ok) return
  copiedParams.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedParams.value = false
  }, 1600)
}

type SamplerFilterId = 'all' | 'popular' | SamplerGroup
const samplerFilter = ref<SamplerFilterId>('all')
const samplerQuery = ref('')

const samplerFilterTabs: Array<{ id: SamplerFilterId; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'popular', label: '常用' },
  { id: 'euler_heun', label: 'Euler / Heun' },
  { id: 'dpm_dpmpp', label: 'DPM / DPM++' },
  { id: 'cfg_pp', label: 'CFG++' },
  { id: 'modern', label: 'RES / 现代' },
  { id: 'classic', label: '经典' },
]

const filteredSamplers = computed(() => {
  const q = samplerQuery.value.trim().toLowerCase()
  return samplers.value.filter((s) => {
    if (!q) {
      if (samplerFilter.value === 'popular' && !s.popular) return false
      if (
        samplerFilter.value !== 'all' &&
        samplerFilter.value !== 'popular' &&
        s.group !== samplerFilter.value
      ) {
        return false
      }
      return true
    }
    return (
      s.name.toLowerCase().includes(q) ||
      s.label.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q)
    )
  })
})

const stepPresets = [16, 20, 24, 28, 32, 40]
const cfgPresets = [4.0, 4.5, 5.0, 5.5, 6.5, 7.5]
const denoisePresets = [
  { value: 0.35, label: '0.35 轻精修' },
  { value: 0.45, label: '0.45 Hires' },
  { value: 0.65, label: '0.65 重绘' },
  { value: 1.0, label: '1.00 文生图' },
]
const sNoisePresets = [
  { value: 0.92, label: '0.92 柔滑' },
  { value: 0.98, label: '0.98 洁净' },
  { value: 1.0, label: '1.00 标准' },
  { value: 1.05, label: '1.05 颗粒细节' },
]

const inlineTendencies = {
  steps: {
    low: '概括轻快、色块平涂、出图快',
    high: '发丝/衣褶/厚涂层次紧实细腻',
  },
  cfg: {
    low: '低饱和柔光、空气感、轮廓柔和',
    high: '高饱和强反差、硬边、强紧扣词条',
  },
  denoise: {
    low: '保留原图结构与色调、轻度锐化精修',
    high: '大幅重塑画风构图（1.00 纯文生图）',
  },
  sNoise: {
    low: '表面平滑洁净、减少杂讯颗粒',
    high: '手绘笔触、织物肌理与胶片颗粒感增强',
  },
} as const

function handleRangeNumber(
  key: 'steps' | 'cfg' | 'denoise' | 'sNoise',
  event: Event,
) {
  const raw = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(raw)) {
    paramsStore.updateParam(key, raw)
  }
}

function handleNotesInput(event: Event) {
  const text = (event.target as HTMLInputElement).value
  paramsStore.updateParam('notes', text)
}

function selectSampler(name: ComfySamplerName) {
  paramsStore.updateParam('sampler', name)
}

function selectScheduler(name: ComfySchedulerName) {
  paramsStore.updateParam('scheduler', name)
}

function speedBadge(tier: 'fast' | 'medium' | 'slow'): string {
  if (tier === 'fast') return '快'
  if (tier === 'medium') return '中'
  return '慢'
}
</script>

<template>
  <section
    class="rounded-xl border border-slate-700/65 bg-[#1B2336] overflow-hidden"
    aria-label="ComfyUI KSampler 与噪声参数控制"
  >
    <!-- Header -->
    <div
      class="flex items-center justify-between gap-2 border-b border-slate-700/50 bg-[#172033] px-4 py-2.5"
    >
      <div class="flex items-center gap-2 min-w-0">
        <SlidersHorizontal class="h-4 w-4 text-emerald-400 shrink-0" />
        <h3 class="text-xs font-semibold text-slate-100">
          KSampler 采样与 Noisy 参数控制
        </h3>
      </div>
      <div class="flex items-center gap-2">
        <span class="hidden sm:inline font-mono text-[10px] text-slate-400">
          {{ clientNamingBadge }}
        </span>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors"
          :class="
            copiedParams
              ? 'border-emerald-400/70 bg-emerald-500 text-slate-950 font-semibold'
              : 'border-emerald-500/45 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
          "
          title="复制当前 ComfyUI 生图参数文本"
          @click="handleCopyParams"
        >
          <Check v-if="copiedParams" class="h-3 w-3 shrink-0" />
          <Copy v-else class="h-3 w-3 shrink-0" />
          <span>{{ copiedParams ? '已复制参数' : '复制参数' }}</span>
        </button>
      </div>
    </div>

    <div class="p-4 space-y-5">
      <!-- Row 1: Steps + CFG side by side -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Steps -->
        <div class="rounded-lg border border-slate-700/55 bg-[#141C2E] p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label
              for="pc-param-steps"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100"
            >
              <Gauge class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Steps</span>
              <span class="font-mono text-[10px] font-normal text-slate-400">迭代步数</span>
            </label>
            <input
              id="pc-param-steps"
              type="number"
              min="1"
              max="100"
              step="1"
              :value="paramsStore.params.steps"
              class="h-7 w-16 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs font-semibold text-emerald-300"
              @input="handleRangeNumber('steps', $event)"
            />
          </div>

          <input
            aria-label="Steps 滑块"
            type="range"
            min="8"
            max="60"
            step="1"
            :value="paramsStore.params.steps"
            class="pc-range w-full"
            @input="handleRangeNumber('steps', $event)"
          />

          <div class="flex flex-wrap gap-1">
            <button
              v-for="val in stepPresets"
              :key="val"
              type="button"
              class="rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors"
              :class="
                paramsStore.params.steps === val
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 font-semibold'
                  : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:border-slate-500 hover:text-slate-200'
              "
              @click="paramsStore.updateParam('steps', val)"
            >
              {{ val }}
            </button>
          </div>

          <div class="grid grid-cols-1 gap-1 rounded-md bg-[#0F172A]/75 px-2 py-1.5 text-[10px] leading-snug">
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingDown class="h-3 w-3 text-sky-400 shrink-0 mt-0.5" />
              <span><strong class="text-sky-300 font-medium">拉低：</strong>{{ inlineTendencies.steps.low }}</span>
            </div>
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingUp class="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
              <span><strong class="text-amber-300 font-medium">拉高：</strong>{{ inlineTendencies.steps.high }}</span>
            </div>
          </div>
        </div>

        <!-- CFG -->
        <div class="rounded-lg border border-slate-700/55 bg-[#141C2E] p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label
              for="pc-param-cfg"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100"
            >
              <Compass class="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span>CFG</span>
              <span class="font-mono text-[10px] font-normal text-slate-400">
                {{ paramsStore.client.paramNamingStyle === 'novelai' ? 'Prompt Guidance' : '引导强度' }}
              </span>
            </label>
            <input
              id="pc-param-cfg"
              type="number"
              min="1"
              max="20"
              step="0.5"
              :value="paramsStore.params.cfg"
              class="h-7 w-16 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs font-semibold text-sky-300"
              @input="handleRangeNumber('cfg', $event)"
            />
          </div>

          <input
            aria-label="CFG 滑块"
            type="range"
            min="1"
            max="14"
            step="0.5"
            :value="paramsStore.params.cfg"
            class="pc-range w-full"
            @input="handleRangeNumber('cfg', $event)"
          />

          <div class="flex flex-wrap gap-1">
            <button
              v-for="val in cfgPresets"
              :key="val"
              type="button"
              class="rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors"
              :class="
                Math.abs(paramsStore.params.cfg - val) < 0.01
                  ? 'border-sky-500/70 bg-sky-500/15 text-sky-300 font-semibold'
                  : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:border-slate-500 hover:text-slate-200'
              "
              @click="paramsStore.updateParam('cfg', val)"
            >
              {{ val.toFixed(1) }}
            </button>
          </div>

          <div class="grid grid-cols-1 gap-1 rounded-md bg-[#0F172A]/75 px-2 py-1.5 text-[10px] leading-snug">
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingDown class="h-3 w-3 text-sky-400 shrink-0 mt-0.5" />
              <span><strong class="text-sky-300 font-medium">拉低：</strong>{{ inlineTendencies.cfg.low }}</span>
            </div>
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingUp class="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
              <span><strong class="text-amber-300 font-medium">拉高：</strong>{{ inlineTendencies.cfg.high }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Row 2: Sampler (ComfyUI sampler_name — full 46 options with search & family filter) -->
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <Cpu class="h-3.5 w-3.5 text-violet-400 shrink-0" />
            <span>Sampler</span>
            <code class="font-mono text-[10px] font-normal text-slate-400">sampler_name</code>
            <span class="font-mono text-[10px] font-normal text-slate-500">
              ({{ filteredSamplers.length }} / {{ samplers.length }})
            </span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="rounded border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-violet-300">
              {{ paramsStore.params.sampler }}
            </span>
            <span
              v-if="activeClientSamplerAlias"
              data-webui-sampler-alias
              class="rounded border border-sky-500/40 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300"
            >
              WebUI: {{ activeClientSamplerAlias }}
            </span>
          </div>
        </div>

        <!-- Sampler Filter Pills + Quick Search -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1" role="tablist" aria-label="采样器族筛选">
            <button
              v-for="tab in samplerFilterTabs"
              :key="tab.id"
              type="button"
              role="tab"
              :aria-selected="samplerFilter === tab.id && !samplerQuery.trim()"
              class="rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors"
              :class="
                samplerFilter === tab.id && !samplerQuery.trim()
                  ? 'border-violet-500/60 bg-violet-500/15 text-violet-200'
                  : 'border-slate-700/70 bg-[#141C2E] text-slate-400 hover:border-slate-500 hover:text-slate-200'
              "
              @click="samplerFilter = tab.id; samplerQuery = ''"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="relative w-full sm:w-52">
            <Search
              class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500"
            />
            <input
              v-model="samplerQuery"
              type="text"
              aria-label="搜索 ComfyUI 采样器"
              placeholder="搜索如 euler / dpmpp / res..."
              class="h-7 w-full rounded-md border border-slate-700 bg-[#0F172A] pl-7 pr-6 font-mono text-[11px] text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-violet-500/70 focus:outline-none"
            />
            <button
              v-if="samplerQuery"
              type="button"
              class="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              aria-label="清空采样器搜索"
              @click="samplerQuery = ''"
            >
              <X class="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          class="max-h-[252px] overflow-y-auto pc-scroll rounded-lg border border-slate-700/55 bg-[#0F172A]/60 p-2"
        >
          <div
            v-if="filteredSamplers.length > 0"
            class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5"
          >
            <button
              v-for="s in filteredSamplers"
              :key="s.name"
              type="button"
              class="flex flex-col rounded-lg border px-2.5 py-2 text-left transition-colors duration-150"
              :class="
                paramsStore.params.sampler === s.name
                  ? 'border-emerald-500/70 bg-emerald-500/14 text-slate-50'
                  : 'border-slate-700/70 bg-[#141C2E] text-slate-300 hover:border-slate-500 hover:bg-[#1E293B]'
              "
              :title="s.summary"
              @click="selectSampler(s.name)"
            >
              <div class="flex w-full items-center justify-between gap-1">
                <span class="font-mono text-[11px] font-semibold truncate">
                  {{ s.name }}
                </span>
                <span
                  class="rounded px-1 py-0.2 text-[9px] font-medium shrink-0"
                  :class="
                    s.stochastic
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-sky-500/15 text-sky-300'
                  "
                >
                  {{ s.stochastic ? '随机演化' : '确定收敛' }}
                </span>
              </div>
              <div class="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-slate-400">
                <span class="truncate">
                  {{
                    getClientSamplerDisplayName(paramsStore.client, s.name)
                      ? `WebUI: ${getClientSamplerDisplayName(paramsStore.client, s.name)}`
                      : s.label
                  }}
                </span>
                <span class="font-mono text-[9px] text-slate-500 shrink-0">
                  速度:{{ speedBadge(s.speedTier) }}
                </span>
              </div>
            </button>
          </div>
          <div v-else class="py-6 text-center text-xs text-slate-400">
            未找到匹配「{{ samplerQuery }}」的采样器
          </div>
        </div>

        <div
          v-if="activeSampler"
          class="rounded-md bg-[#0F172A]/75 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-300"
        >
          <strong class="text-violet-300 font-medium">{{ activeSampler.label }}：</strong>{{ activeSampler.summary }}
        </div>
      </div>

      <!-- Row 3: Scheduler (ComfyUI scheduler — full 9 options) -->
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <Activity class="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            <span>Scheduler</span>
            <code class="font-mono text-[10px] font-normal text-slate-400">scheduler</code>
            <span class="font-mono text-[10px] font-normal text-slate-500">
              ({{ schedulers.length }} 项)
            </span>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="rounded border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-cyan-300">
              {{ paramsStore.params.scheduler }}
            </span>
            <span
              v-if="activeClientSchedulerAlias"
              data-webui-scheduler-alias
              class="rounded border border-sky-500/40 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300"
            >
              WebUI: {{ activeClientSchedulerAlias }}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          <button
            v-for="sc in schedulers"
            :key="sc.name"
            type="button"
            class="flex flex-col rounded-lg border px-2.5 py-2 text-left transition-colors duration-150"
            :class="
              paramsStore.params.scheduler === sc.name
                ? 'border-emerald-500/70 bg-emerald-500/14 text-slate-50'
                : 'border-slate-700/70 bg-[#141C2E] text-slate-300 hover:border-slate-500 hover:bg-[#1E293B]'
            "
            :title="sc.noiseCurve"
            @click="selectScheduler(sc.name)"
          >
            <span class="font-mono text-[11px] font-semibold truncate">
              {{ sc.name }}
            </span>
            <span class="mt-0.5 text-[10px] text-slate-400 truncate">
              {{
                getClientSchedulerDisplayName(paramsStore.client, sc.name)
                  ? `WebUI: ${getClientSchedulerDisplayName(paramsStore.client, sc.name)}`
                  : sc.label
              }}
            </span>
          </button>
        </div>

        <div
          v-if="activeScheduler"
          class="rounded-md bg-[#0F172A]/75 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-300"
        >
          <strong class="text-cyan-300 font-medium">{{ activeScheduler.label }}：</strong>{{ activeScheduler.summary }}
        </div>
      </div>

      <!-- Row 4: Noisy Controls (denoise & s_noise) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Denoise -->
        <div class="rounded-lg border border-slate-700/55 bg-[#141C2E] p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label
              for="pc-param-denoise"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100"
            >
              <Waves class="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Denoise</span>
              <span class="font-mono text-[10px] font-normal text-slate-400">去噪幅度</span>
            </label>
            <input
              id="pc-param-denoise"
              type="number"
              min="0"
              max="1"
              step="0.05"
              :value="paramsStore.params.denoise"
              class="h-7 w-16 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs font-semibold text-amber-300"
              @input="handleRangeNumber('denoise', $event)"
            />
          </div>

          <input
            aria-label="Denoise 滑块"
            type="range"
            min="0.05"
            max="1"
            step="0.05"
            :value="paramsStore.params.denoise"
            class="pc-range w-full"
            @input="handleRangeNumber('denoise', $event)"
          />

          <div class="flex flex-wrap gap-1">
            <button
              v-for="item in denoisePresets"
              :key="item.value"
              type="button"
              class="rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors"
              :class="
                Math.abs(paramsStore.params.denoise - item.value) < 0.005
                  ? 'border-amber-500/70 bg-amber-500/15 text-amber-300 font-semibold'
                  : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:border-slate-500 hover:text-slate-200'
              "
              @click="paramsStore.updateParam('denoise', item.value)"
            >
              {{ item.label }}
            </button>
          </div>

          <div class="grid grid-cols-1 gap-1 rounded-md bg-[#0F172A]/75 px-2 py-1.5 text-[10px] leading-snug">
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingDown class="h-3 w-3 text-sky-400 shrink-0 mt-0.5" />
              <span><strong class="text-sky-300 font-medium">拉低：</strong>{{ inlineTendencies.denoise.low }}</span>
            </div>
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingUp class="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
              <span><strong class="text-amber-300 font-medium">拉高：</strong>{{ inlineTendencies.denoise.high }}</span>
            </div>
          </div>
        </div>

        <!-- s_noise -->
        <div class="rounded-lg border border-slate-700/55 bg-[#141C2E] p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <label
              for="pc-param-snoise"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100"
            >
              <Waves class="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span class="font-mono">s_noise</span>
              <span class="font-mono text-[10px] font-normal text-slate-400">采样噪声系数</span>
            </label>
            <input
              id="pc-param-snoise"
              type="number"
              min="0.5"
              max="1.5"
              step="0.01"
              :value="paramsStore.params.sNoise"
              class="h-7 w-16 rounded border border-slate-700 bg-[#0F172A] px-2 text-center font-mono text-xs font-semibold text-cyan-300"
              @input="handleRangeNumber('sNoise', $event)"
            />
          </div>

          <input
            aria-label="s_noise 滑块"
            type="range"
            min="0.75"
            max="1.25"
            step="0.01"
            :value="paramsStore.params.sNoise"
            class="pc-range w-full"
            @input="handleRangeNumber('sNoise', $event)"
          />

          <div class="flex flex-wrap gap-1">
            <button
              v-for="item in sNoisePresets"
              :key="item.value"
              type="button"
              class="rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors"
              :class="
                Math.abs(paramsStore.params.sNoise - item.value) < 0.005
                  ? 'border-cyan-500/70 bg-cyan-500/15 text-cyan-300 font-semibold'
                  : 'border-slate-700 bg-[#1B2336] text-slate-400 hover:border-slate-500 hover:text-slate-200'
              "
              @click="paramsStore.updateParam('sNoise', item.value)"
            >
              {{ item.label }}
            </button>
          </div>

          <div class="grid grid-cols-1 gap-1 rounded-md bg-[#0F172A]/75 px-2 py-1.5 text-[10px] leading-snug">
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingDown class="h-3 w-3 text-sky-400 shrink-0 mt-0.5" />
              <span><strong class="text-sky-300 font-medium">拉低：</strong>{{ inlineTendencies.sNoise.low }}</span>
            </div>
            <div class="flex items-start gap-1 text-slate-300">
              <TrendingUp class="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
              <span><strong class="text-amber-300 font-medium">拉高：</strong>{{ inlineTendencies.sNoise.high }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Optional Parameter Notes (ready to persist with presets/snapshots in Phase 4) -->
      <div class="flex items-center gap-2 rounded-lg border border-slate-700/50 bg-[#131B2E] px-3 py-2">
        <StickyNote class="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <label for="pc-param-notes" class="sr-only">参数备注</label>
        <input
          id="pc-param-notes"
          type="text"
          :value="paramsStore.params.notes ?? ''"
          placeholder="可选：记录该组参数对应的底模版本、VAE 或二阶段工作流备注（随配置摘要导出）"
          class="w-full bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
          @input="handleNotesInput"
        />
      </div>
    </div>
  </section>
</template>
