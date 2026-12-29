<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ChevronDown,
  Check,
  ArrowRightLeft,
  Sparkles,
  Cpu,
  Monitor,
  Layers,
  Info,
  X,
} from 'lucide-vue-next'
import {
  evaluateModelClientCompatibility,
  resolveEffectiveSyntaxOptions,
  type BuiltinPromptProfile,
  type ModelClientCompatibilityStatus,
  type ProfileCategory,
  type PromptClientProfile,
  type ZoneId,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useEditorStore } from '@/stores/editor'
import { useWorkspaceStore } from '@/stores/workspace'
import { getZoneAccent } from '@/utils/zoneTheme'

const app = useAppStore()
const editor = useEditorStore()
const workspace = useWorkspaceStore()

type OpenMenu = 'model' | 'client' | null
const openMenu = ref<OpenMenu>(null)
const modelTriggerRef = ref<HTMLButtonElement | null>(null)
const clientTriggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelPosition = ref<{ top: number; left: number }>({ top: 52, left: 16 })

const CATEGORY_META: Array<{ id: ProfileCategory; label: string; desc: string }> = [
  { id: 'anime', label: '二次元 / Danbooru 与混写系', desc: '共享 12.9 万 Danbooru 词库与各自专属语法' },
  { id: 'dit_nl', label: '自然语言 / DiT 新架构', desc: 'T5 / LLM 长句语义理解与混写' },
  { id: 'general', label: '写实 / 经典架构', desc: '摄影镜头词组与 1MP / 512px 像素桶' },
]

const groupedProfiles = computed(() =>
  CATEGORY_META.map((cat) => ({
    ...cat,
    profiles: app.availableProfiles.filter((p) => p.category === cat.id),
  })).filter((g) => g.profiles.length > 0),
)

const savedDraftSet = computed(() => new Set(workspace.savedDraftProfileIds))
const hasCurrentTokens = computed(() => editor.documentStats.totalTokens > 0)

function getClientCompat(client: PromptClientProfile) {
  return evaluateModelClientCompatibility(app.activeProfile, client)
}

function getClientEffectiveSummary(client: PromptClientProfile): string {
  const opts = resolveEffectiveSyntaxOptions(app.activeProfile, client)
  const weightLabel =
    opts.weightSyntax === 'comfy'
      ? '(tag:1.15)'
      : opts.weightSyntax === 'invokeai'
        ? '(tag)1.15'
        : opts.weightSyntax === 'nai-v4'
          ? '1.15::tag::'
          : opts.weightSyntax === 'nai-braces'
            ? '{tag}'
            : '无权重括号'
  const dynLabel =
    opts.dynamicSyntax === 'swarm-random'
      ? '<random:a|b>'
      : opts.dynamicSyntax === 'nai-bars'
        ? '||a|b||'
        : opts.dynamicSyntax === 'plain-first'
          ? '首项直出'
          : '{a|b}'
  const extras: string[] = [weightLabel, dynLabel]
  if (opts.escapeParentheses) extras.push('\\(\\)转义')
  if (opts.enableBreak) extras.push('BREAK')
  if (opts.enableLora) extras.push('<lora>')
  return extras.join(' · ')
}

function compatBadgeClass(status: ModelClientCompatibilityStatus): string {
  if (status === 'native') {
    return 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
  }
  if (status === 'compatible') {
    return 'border-sky-500/40 bg-sky-500/12 text-sky-300'
  }
  return 'border-amber-500/45 bg-amber-500/12 text-amber-300'
}

function updatePanelPosition(menu: Exclude<OpenMenu, null>) {
  const btn = menu === 'model' ? modelTriggerRef.value : clientTriggerRef.value
  if (!btn) return
  const rect = btn.getBoundingClientRect()
  const panelWidth = Math.min(448, window.innerWidth - 24)
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - panelWidth - 12))
  panelPosition.value = {
    top: Math.round(rect.bottom + 8),
    left: Math.round(left),
  }
}

async function toggleMenu(menu: Exclude<OpenMenu, null>) {
  if (openMenu.value === menu) {
    openMenu.value = null
    return
  }
  openMenu.value = menu
  await nextTick()
  updatePanelPosition(menu)
}

function closeMenu() {
  openMenu.value = null
}

async function handleSelectProfile(profile: BuiltinPromptProfile<ZoneId>) {
  if (profile.id === app.activeProfileId) {
    closeMenu()
    return
  }
  closeMenu()
  const res = await workspace.switchProfile(profile.id)
  if (res.switched) {
    const clientSuffix = res.autoSwitchedClient
      ? `，客户端已自动匹配为「${res.client.shortName}」`
      : `（客户端：${res.client.shortName}）`
    app.showToast(
      res.restoredDraft
        ? `已切换至「${profile.name}」并还原独立草稿${clientSuffix}`
        : `已切换至「${profile.name}」${clientSuffix}`,
      'info',
      3000,
    )
  }
}

async function handleSelectClient(client: PromptClientProfile) {
  if (client.id === app.activeClientId) {
    closeMenu()
    return
  }
  closeMenu()
  const res = await workspace.switchClient(client.id)
  if (res.switched) {
    app.showToast(
      `已切换客户端至「${client.name}」（${res.compatibility.label}），已选词条保持不变并实时重排语法`,
      res.compatibility.status === 'uncommon' ? 'warning' : 'success',
      3000,
    )
  }
}

async function handleMigrateToProfile(profile: BuiltinPromptProfile<ZoneId>) {
  closeMenu()
  const result = await workspace.migrateCurrentPromptToProfile(profile.id, 'replace')
  const detail =
    result.notes.length > 0
      ? `（${result.notes[0]}）`
      : result.adaptedCount > 0
        ? `（自动适配 ${result.adaptedCount} 项语法/前缀）`
        : ''
  app.showToast(
    `已将 ${result.totalTokens} 个词块迁移至「${profile.shortName} × ${app.activeClient.shortName}」${detail}`,
    'success',
    3200,
  )
}

function handleDocumentPointerDown(event: MouseEvent) {
  if (!openMenu.value) return
  const target = event.target as Node | null
  if (!target) return
  if (
    modelTriggerRef.value?.contains(target) ||
    clientTriggerRef.value?.contains(target) ||
    panelRef.value?.contains(target)
  ) {
    return
  }
  closeMenu()
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (openMenu.value && event.key === 'Escape') {
    event.preventDefault()
    const prev = openMenu.value
    closeMenu()
    if (prev === 'client') {
      clientTriggerRef.value?.focus()
    } else {
      modelTriggerRef.value?.focus()
    }
  }
}

function handleViewportResize() {
  if (openMenu.value) {
    updatePanelPosition(openMenu.value)
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
  window.addEventListener('resize', handleViewportResize)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
  window.removeEventListener('resize', handleViewportResize)
})
</script>

<template>
  <div class="relative inline-flex items-center gap-1 shrink-0">
    <!-- Pill 1: Model Selector -->
    <button
      ref="modelTriggerRef"
      type="button"
      data-model-switcher-trigger
      :aria-expanded="openMenu === 'model'"
      aria-haspopup="dialog"
      class="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors shrink-0"
      :class="
        openMenu === 'model'
          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/70 hover:bg-emerald-500/18'
      "
      :title="`当前生图模型：${app.activeProfile.name}（点击切换模型或跨模型迁移词条）`"
      @click="toggleMenu('model')"
    >
      <span
        class="h-1.5 w-1.5 rounded-full shrink-0"
        :class="getZoneAccent(app.activeProfile.accentToken).dot"
      />
      <span class="font-semibold tracking-tight">{{ app.activeProfile.shortName }}</span>
      <ChevronDown
        class="h-3 w-3 shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': openMenu === 'model' }"
      />
    </button>

    <span
      aria-hidden="true"
      class="text-[10px] font-mono text-slate-500 select-none"
    >×</span>

    <!-- Pill 2: Client Selector -->
    <button
      ref="clientTriggerRef"
      type="button"
      data-client-switcher-trigger
      :aria-expanded="openMenu === 'client'"
      aria-haspopup="dialog"
      class="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors shrink-0"
      :class="
        openMenu === 'client'
          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
          : app.modelClientCompatibility.status === 'uncommon'
            ? 'border-amber-500/50 bg-amber-500/12 text-amber-300 hover:border-amber-400'
            : 'border-sky-500/35 bg-sky-500/10 text-sky-300 hover:border-sky-400/70 hover:bg-sky-500/18'
      "
      :title="`当前客户端：${app.activeClient.name}（${app.modelClientCompatibility.label}，点击切换 ComfyUI / WebUI / SwarmUI / InvokeAI / NovelAI / 纯文本）`"
      @click="toggleMenu('client')"
    >
      <Monitor class="h-3 w-3 shrink-0 opacity-85" />
      <span class="font-semibold tracking-tight">{{ app.activeClient.shortName }}</span>
      <ChevronDown
        class="h-3 w-3 shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': openMenu === 'client' }"
      />
    </button>

    <Teleport to="body">
      <Transition name="pc-modal">
        <div
          v-if="openMenu"
          ref="panelRef"
          role="dialog"
          :aria-label="openMenu === 'model' ? '生图模型架构切换器' : '目标客户端语法切换器'"
          class="fixed z-50 w-[min(448px,calc(100vw-24px))] rounded-xl border border-slate-700/80 bg-[#131B2E] shadow-2xl overflow-hidden"
          :style="{
            top: `${panelPosition.top}px`,
            left: `${panelPosition.left}px`,
          }"
        >
          <!-- ===================== MODEL SELECTOR POPOVER ===================== -->
          <template v-if="openMenu === 'model'">
            <div class="border-b border-slate-700/60 bg-[#161F34] px-3.5 py-2.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Cpu class="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>自选生图模型架构</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="font-mono text-[10px] text-slate-400">
                    {{ app.availableProfiles.length }} 套内置模型
                  </span>
                  <button
                    type="button"
                    class="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    aria-label="关闭模型选择弹窗"
                    @click="closeMenu"
                  >
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p class="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <Info class="h-3.5 w-3.5 shrink-0 text-emerald-400/85 mt-0.5" />
                <span>模型决定词条结构、质量/画师前缀、编码器窗口与训练分辨率桶；可与任意客户端自由组合，且每个模型独立保存草稿。</span>
              </p>
            </div>

            <div class="max-h-[min(66vh,500px)] overflow-y-auto pc-scroll p-2.5 space-y-3">
              <section
                v-for="group in groupedProfiles"
                :key="group.id"
                class="space-y-1"
              >
                <div class="flex items-center justify-between px-1.5">
                  <h3 class="text-[11px] font-semibold text-slate-300">
                    {{ group.label }}
                  </h3>
                  <span class="text-[10px] text-slate-500">
                    {{ group.desc }}
                  </span>
                </div>

                <div class="space-y-1">
                  <div
                    v-for="p in group.profiles"
                    :key="p.id"
                    class="flex items-center gap-1.5 rounded-lg border p-1.5 transition-colors"
                    :class="
                      p.id === app.activeProfileId
                        ? 'border-emerald-500/55 bg-emerald-500/10'
                        : 'border-slate-700/50 bg-[#1B2336]/80 hover:border-slate-600 hover:bg-[#1E293B]'
                    "
                  >
                    <button
                      type="button"
                      :data-profile-option="p.id"
                      class="flex flex-1 items-start gap-2 min-w-0 text-left px-1 py-0.5"
                      @click="handleSelectProfile(p)"
                    >
                      <span
                        class="mt-1.5 h-2 w-2 rounded-full shrink-0"
                        :class="getZoneAccent(p.accentToken).dot"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                          <span class="text-xs font-semibold text-slate-100">
                            {{ p.name }}
                          </span>
                          <span
                            class="rounded border border-slate-700/70 bg-[#0F172A]/80 px-1.5 py-0.2 font-mono text-[9px] text-slate-300"
                          >
                            {{ p.dialectLabel }}
                          </span>
                          <span
                            v-if="savedDraftSet.has(p.id) && p.id !== app.activeProfileId"
                            class="inline-flex items-center gap-0.5 rounded bg-emerald-500/12 border border-emerald-500/30 px-1 py-0.2 text-[9px] text-emerald-300"
                            title="本地已保存该模型的独立草稿"
                          >
                            <Layers class="h-2.5 w-2.5" />
                            <span>已存草稿</span>
                          </span>
                        </div>
                        <p class="mt-0.5 text-[10px] leading-snug text-slate-400 line-clamp-2">
                          {{ p.description }}
                        </p>
                      </div>
                    </button>

                    <div class="shrink-0 pr-1">
                      <span
                        v-if="p.id === app.activeProfileId"
                        class="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-1 text-[10px] font-semibold text-slate-950"
                      >
                        <Check class="h-3 w-3" />
                        <span>当前</span>
                      </span>
                      <button
                        v-else-if="hasCurrentTokens"
                        type="button"
                        :data-profile-migrate="p.id"
                        class="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/12 px-2 py-1 text-[10px] font-medium text-sky-300 hover:bg-sky-500/22 hover:border-sky-400 transition-colors"
                        :title="`将当前工作区的词条自动适配质量/画师格式并迁移至 ${p.shortName}（原模型草稿保留不变）`"
                        @click.stop="handleMigrateToProfile(p)"
                      >
                        <ArrowRightLeft class="h-3 w-3 shrink-0" />
                        <span>迁移词条</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div class="border-t border-slate-700/60 bg-[#0F172A]/90 px-3.5 py-2 flex items-start gap-2 text-[10px] text-slate-400">
              <Sparkles class="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span class="leading-relaxed">
                <strong class="text-slate-200 font-medium">{{ app.activeProfile.shortName }} 规范提示：</strong>
                {{ app.activeProfile.guidanceHint }}
              </span>
            </div>
          </template>

          <!-- ===================== CLIENT SELECTOR POPOVER ===================== -->
          <template v-else>
            <div class="border-b border-slate-700/60 bg-[#161F34] px-3.5 py-2.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Monitor class="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span>自选目标生图客户端</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="font-mono text-[10px] text-slate-400">
                    当前模型：{{ app.activeProfile.shortName }}
                  </span>
                  <button
                    type="button"
                    class="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    aria-label="关闭客户端选择弹窗"
                    @click="closeMenu"
                  >
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p class="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <Info class="h-3.5 w-3.5 shrink-0 text-sky-400/85 mt-0.5" />
                <span>客户端决定权重括号语法、动态抽卡格式、括号转义、BREAK / LoRA 开关与参数名称对照；切换客户端不会清空已选词条。</span>
              </p>
            </div>

            <div class="max-h-[min(66vh,500px)] overflow-y-auto pc-scroll p-2.5 space-y-1.5">
              <button
                v-for="c in app.availableClients"
                :key="c.id"
                type="button"
                :data-client-option="c.id"
                class="w-full flex items-start gap-2.5 rounded-lg border p-2 text-left transition-colors"
                :class="
                  c.id === app.activeClientId
                    ? 'border-sky-500/60 bg-sky-500/12'
                    : 'border-slate-700/50 bg-[#1B2336]/80 hover:border-slate-600 hover:bg-[#1E293B]'
                "
                @click="handleSelectClient(c)"
              >
                <span
                  class="mt-1.5 h-2 w-2 rounded-full shrink-0"
                  :class="getZoneAccent(c.accentToken).dot"
                />
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-xs font-semibold text-slate-100">
                        {{ c.name }}
                      </span>
                      <span
                        class="rounded border px-1.5 py-0.2 text-[9px] font-medium"
                        :class="compatBadgeClass(getClientCompat(c).status)"
                      >
                        {{ getClientCompat(c).label }}
                      </span>
                    </div>
                    <span
                      v-if="c.id === app.activeClientId"
                      class="inline-flex items-center gap-1 rounded-md bg-sky-500 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950 shrink-0"
                    >
                      <Check class="h-3 w-3" />
                      <span>当前</span>
                    </span>
                  </div>
                  <p class="text-[10px] leading-snug text-slate-400">
                    {{ c.description }}
                  </p>
                  <div class="flex items-center gap-1.5 rounded bg-[#0F172A]/80 px-2 py-1 font-mono text-[10px] text-slate-300">
                    <span class="text-slate-500 shrink-0">生效格式:</span>
                    <span class="truncate">{{ getClientEffectiveSummary(c) }}</span>
                  </div>
                </div>
              </button>
            </div>

            <div class="border-t border-slate-700/60 bg-[#0F172A]/90 px-3.5 py-2 flex items-start gap-2 text-[10px] text-slate-400">
              <Sparkles class="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span class="leading-relaxed">
                <strong class="text-slate-200 font-medium">当前组合（{{ app.activeProfile.shortName }} × {{ app.activeClient.shortName }}）：</strong>
                {{ app.modelClientCompatibility.note }}
              </span>
            </div>
          </template>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
