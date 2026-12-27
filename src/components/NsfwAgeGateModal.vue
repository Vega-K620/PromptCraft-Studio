<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ShieldAlert, LockOpen, X, Check } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { trapFocusKeydown } from '@/utils/focusTrap'

const app = useAppStore()

const dialogRef = ref<HTMLElement | null>(null)
const confirmedAdult = ref(false)
const rememberChoice = ref(false)
let previouslyFocused: HTMLElement | null = null

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    app.closeAgeGateModal()
    return
  }
  trapFocusKeydown(event, dialogRef.value)
}

function handleConfirm() {
  if (!confirmedAdult.value) return
  app.confirmAgeGateAndEnableNsfw(rememberChoice.value)
  app.showToast('已解锁 NSFW (18+) 专项分类卡片，可随时一键隐藏或重新上锁', 'info', 2800)
}

onMounted(() => {
  previouslyFocused = document.activeElement as HTMLElement | null
  window.addEventListener('keydown', handleKeydown, true)
  dialogRef.value?.focus()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, true)
  previouslyFocused?.focus?.()
})
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
    @mousedown.self="app.closeAgeGateModal()"
  >
    <div
      ref="dialogRef"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nsfw-age-gate-title"
      tabindex="-1"
      class="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#131B2E] shadow-2xl overflow-hidden focus:outline-none"
    >
      <!-- Header -->
      <div class="flex items-center justify-between gap-3 border-b border-slate-700/60 bg-[#161F34] px-5 py-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400"
          >
            <ShieldAlert class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <h2 id="nsfw-age-gate-title" class="text-sm font-semibold text-slate-50">
                18+ 年龄确认
              </h2>
              <span
                class="rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-rose-300"
              >
                R-18
              </span>
            </div>
            <p class="text-[11px] text-slate-400">
              开启 NSFW 专项提示词分类卡片前需完成成年确认
            </p>
          </div>
        </div>

        <button
          type="button"
          class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
          aria-label="关闭确认弹窗"
          @click="app.closeAgeGateModal()"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Body -->
      <div class="p-5 space-y-4 text-xs text-slate-300">
        <div class="rounded-xl border border-slate-700/60 bg-[#0F172A]/85 p-3.5 space-y-2 leading-relaxed">
          <p class="text-slate-200 font-medium">
            该选项卡片包含以下 5 大类成人向 Danbooru 提示词整理：
          </p>
          <ul class="space-y-1 text-[11px] text-slate-400 list-disc pl-4">
            <li><strong class="text-slate-200">分级与审查控制</strong>：NSFW 分级、无码及负面去马赛克/圣光标签</li>
            <li><strong class="text-slate-200">内衣、泳装与贴身服饰</strong>：情趣内衣、比基尼、丝袜吊带与透视衣物</li>
            <li><strong class="text-slate-200">裸露程度与体态展现</strong>：局部露肤、裸体及肌肤质感/体型比例</li>
            <li><strong class="text-slate-200">神态、姿势与氛围张力</strong>：魅惑神态、潮红微汗、躺卧回眸等动作词</li>
            <li><strong class="text-slate-200">私密场景与光影布景</strong>：卧室、温泉、浴室水汽与柔暖光影氛围</li>
          </ul>
          <p class="text-[11px] text-slate-500 pt-1">
            纯本地离线运行，默认隐藏。开启后可随时点击卡片右上角一键隐藏或重新上锁。
          </p>
        </div>

        <!-- Mandatory 18+ confirmation checkbox -->
        <label
          class="flex items-start gap-2.5 rounded-xl border p-3 transition-colors cursor-pointer"
          :class="
            confirmedAdult
              ? 'border-rose-500/60 bg-rose-500/10 text-slate-100'
              : 'border-slate-700/70 bg-[#1B2336]/70 text-slate-300 hover:border-slate-500/80'
          "
        >
          <input
            v-model="confirmedAdult"
            type="checkbox"
            class="sr-only"
          />
          <span
            class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
            :class="
              confirmedAdult
                ? 'border-rose-400 bg-rose-500 text-slate-950'
                : 'border-slate-500 bg-[#0F172A]'
            "
          >
            <Check v-if="confirmedAdult" class="h-3 w-3 stroke-[3]" />
          </span>
          <span class="leading-snug">
            我确认本人已<strong>年满 18 周岁</strong>（并达到所在国家/地区法定成年年龄），自愿解锁并查看成人向提示词分类卡片。
          </span>
        </label>

        <!-- Optional remember toggle -->
        <label class="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer px-1">
          <input
            v-model="rememberChoice"
            type="checkbox"
            class="h-3.5 w-3.5 rounded border-slate-600 bg-[#0F172A] accent-emerald-500"
          />
          <span>本机记住已满 18 岁确认状态（下次开启卡片不再重复弹窗）</span>
        </label>
      </div>

      <!-- Footer -->
      <div class="flex items-center justify-end gap-2 border-t border-slate-700/60 bg-[#161F34] px-5 py-3.5">
        <button
          type="button"
          class="rounded-lg border border-slate-700/80 bg-[#1E293B] px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-slate-100 transition-colors"
          @click="app.closeAgeGateModal()"
        >
          取消 / 保持隐藏
        </button>
        <button
          type="button"
          :disabled="!confirmedAdult"
          class="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors"
          :class="
            confirmedAdult
              ? 'bg-rose-500 text-slate-950 hover:bg-rose-400'
              : 'bg-slate-800 text-slate-500 border border-slate-700/60'
          "
          @click="handleConfirm"
        >
          <LockOpen class="h-3.5 w-3.5" />
          <span>确认已满 18 岁并开启</span>
        </button>
      </div>
    </div>
  </div>
</template>
