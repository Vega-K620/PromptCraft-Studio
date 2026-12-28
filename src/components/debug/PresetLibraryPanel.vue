<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BookmarkPlus,
  Download,
  Layers,
  PackageCheck,
  Plus,
  Replace,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-vue-next'
import type { PromptPreset, PromptPresetKind, ZoneId } from '@/core'
import { useEditorStore } from '@/stores/editor'
import { useParamsStore } from '@/stores/params'
import { useWorkspaceStore } from '@/stores/workspace'
import { downloadJsonFile } from '@/utils/storage'
import { getZoneAccent } from '@/utils/zoneTheme'
import CollapseTransition from '@/components/common/CollapseTransition.vue'

const emit = defineEmits<{
  notify: [payload: { tone: 'success' | 'error' | 'info'; message: string }]
}>()

const editor = useEditorStore()
const paramsStore = useParamsStore()
const workspace = useWorkspaceStore()

// Create form state
const presetName = ref('')
const presetKind = ref<PromptPresetKind>('full_recipe')
const presetDesc = ref('')
const presetTagsInput = ref('')
const selectedFragmentZones = ref<ZoneId[]>(['quality', 'artist_style', 'scene_lighting'])

// Browser state
const searchQuery = ref('')
const filterKind = ref<'all' | PromptPresetKind>('all')
const confirmDeleteId = ref<string | null>(null)
const expandedPresetId = ref<string | null>(null)

function toggleFragmentZone(zoneId: ZoneId) {
  const idx = selectedFragmentZones.value.indexOf(zoneId)
  if (idx >= 0) {
    selectedFragmentZones.value.splice(idx, 1)
  } else {
    selectedFragmentZones.value.push(zoneId)
  }
}

function selectNonEmptyZones() {
  const nonEmpty = editor.profile.defaultZoneOrder.filter(
    (z) => editor.doc.tracks[z].items.length > 0,
  )
  selectedFragmentZones.value =
    nonEmpty.length > 0 ? [...nonEmpty] : [...editor.profile.defaultZoneOrder]
}

function selectAllZones() {
  selectedFragmentZones.value = [...editor.profile.defaultZoneOrder]
}

function selectPositiveZones() {
  selectedFragmentZones.value = editor.profile.zones
    .filter((z) => z.polarity === 'positive')
    .map((z) => z.id)
}

async function handleSavePreset() {
  if (
    presetKind.value === 'prompt_fragment' &&
    selectedFragmentZones.value.length === 0
  ) {
    emit('notify', {
      tone: 'error',
      message: '请至少勾选一个要保存的提示词分区。',
    })
    return
  }

  const tags = presetTagsInput.value
    .split(/[,，\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)

  const created = await workspace.saveCurrentAsPreset({
    name: presetName.value,
    kind: presetKind.value,
    description: presetDesc.value,
    tags,
    includedZones:
      presetKind.value === 'prompt_fragment'
        ? [...selectedFragmentZones.value]
        : undefined,
  })

  presetName.value = ''
  presetDesc.value = ''
  presetTagsInput.value = ''

  emit('notify', {
    tone: 'success',
    message:
      created.kind === 'full_recipe'
        ? `已保存完整方案预设「${created.name}」（含 ComfyGenParams）`
        : `已保存提示词片段预设「${created.name}」`,
  })
}

const filteredPresets = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return workspace.presets.filter((preset) => {
    if (filterKind.value !== 'all' && preset.kind !== filterKind.value) {
      return false
    }
    if (!q) return true
    if (preset.name.toLowerCase().includes(q)) return true
    if (preset.description?.toLowerCase().includes(q)) return true
    if (preset.tags?.some((t) => t.toLowerCase().includes(q))) return true
    for (const track of Object.values(preset.doc.tracks)) {
      if (
        track?.items.some(
          (item) =>
            (item.kind === 'tag' &&
              (item.raw.toLowerCase().includes(q) ||
                item.zh?.toLowerCase().includes(q))) ||
            (item.kind === 'lora' && item.name.toLowerCase().includes(q)),
        )
      ) {
        return true
      }
    }
    return false
  })
})

function countPresetTokens(preset: PromptPreset<ZoneId>): number {
  const zones = preset.includedZones ?? editor.profile.defaultZoneOrder
  let total = 0
  for (const z of zones) {
    total += preset.doc.tracks[z]?.items.length ?? 0
  }
  return total
}

function getPresetNonEmptyZones(preset: PromptPreset<ZoneId>): ZoneId[] {
  const zones = preset.includedZones ?? editor.profile.defaultZoneOrder
  return zones.filter((z) => (preset.doc.tracks[z]?.items.length ?? 0) > 0)
}

function getZoneLabel(zoneId: ZoneId): string {
  return editor.profile.zones.find((z) => z.id === zoneId)?.label ?? zoneId
}

function formatZoneTokensPreview(preset: PromptPreset<ZoneId>, zoneId: ZoneId): string {
  const items = preset.doc.tracks[zoneId]?.items ?? []
  return items
    .map((item) => {
      if (item.kind === 'tag') {
        return item.weight !== 1 ? `(${item.raw}:${item.weight})` : item.raw
      }
      if (item.kind === 'lora') {
        return `<lora:${item.name}:${item.weight}>`
      }
      if (item.kind === 'break') {
        return 'BREAK'
      }
      return `{${item.options.map((o) => o.raw).join('|')}}`
    })
    .join(', ')
}

function handleApply(preset: PromptPreset<ZoneId>, mode: 'replace' | 'append') {
  const res = workspace.applyPreset(preset.id, mode, {
    applyParams: mode === 'replace' && preset.kind === 'full_recipe',
  })
  if (!res.ok) return
  const modeLabel = mode === 'replace' ? '覆盖套用' : '追加合并'
  const paramSuffix = res.appliedParams ? '并同步更新生图参数' : ''
  emit('notify', {
    tone: 'success',
    message: `已${modeLabel}预设「${preset.name}」（写入 ${res.appliedTokens} 个词块${paramSuffix ? `，${paramSuffix}` : ''}）`,
  })
}

function handleExportSingle(preset: PromptPreset<ZoneId>) {
  const payload = workspace.exportPresetPayload(preset.id)
  if (!payload) return
  const safeName = preset.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 32)
  downloadJsonFile(`promptcraft-preset-${safeName || preset.id}.json`, payload)
  emit('notify', {
    tone: 'success',
    message: `已导出单项预设 JSON：「${preset.name}」`,
  })
}

async function handleDelete(preset: PromptPreset<ZoneId>) {
  if (confirmDeleteId.value !== preset.id) {
    confirmDeleteId.value = preset.id
    setTimeout(() => {
      if (confirmDeleteId.value === preset.id) confirmDeleteId.value = null
    }, 3000)
    return
  }
  const ok = await workspace.deletePreset(preset.id)
  confirmDeleteId.value = null
  if (ok) {
    emit('notify', {
      tone: 'info',
      message: `已删除预设「${preset.name}」`,
    })
  }
}
</script>

<template>
  <div
    class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[350px_minmax(0,1fr)] xl:grid-cols-[370px_minmax(0,1fr)] overflow-hidden"
  >
    <!-- Left Sidebar: Save Current Workspace as Preset -->
    <aside
      class="pc-pane-left flex flex-col border-b lg:border-b-0 lg:border-r border-slate-700/60 bg-[#131B2E] min-h-0 overflow-y-auto pc-scroll p-4 space-y-3.5"
      aria-label="新建预设配方表单"
    >
      <div class="flex items-center gap-2">
        <BookmarkPlus class="h-4 w-4 text-emerald-400 shrink-0" />
        <h2 class="text-xs font-semibold text-slate-100">
          保存当前配置为预设配方
        </h2>
      </div>

      <!-- Preset Kind Switcher -->
      <div class="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-700/60 bg-[#0F172A] p-1">
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors"
          :class="
            presetKind === 'full_recipe'
              ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-200'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="presetKind = 'full_recipe'"
        >
          <PackageCheck class="h-3.5 w-3.5 shrink-0" />
          <span>完整方案</span>
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors"
          :class="
            presetKind === 'prompt_fragment'
              ? 'bg-violet-500/20 border border-violet-500/45 text-violet-200'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          "
          @click="presetKind = 'prompt_fragment'"
        >
          <Layers class="h-3.5 w-3.5 shrink-0" />
          <span>提示词片段</span>
        </button>
      </div>

      <p class="text-[11px] leading-relaxed text-slate-400">
        <template v-if="presetKind === 'full_recipe'">
          保存当前全部 8 大分区提示词、语法开关，并<strong class="text-emerald-300 font-medium">绑定当前 ComfyUI 生图参数</strong>（{{ paramsStore.params.width }}×{{ paramsStore.params.height }} · {{ paramsStore.params.steps }}s · CFG {{ paramsStore.params.cfg }} · {{ paramsStore.params.sampler }}）。
        </template>
        <template v-else>
          仅保存勾选分区内的提示词模块（如画质底料、光影模板或常用负面词），套用时<strong class="text-violet-300 font-medium">不会修改当前生图参数</strong>。
        </template>
      </p>

      <!-- Zone Selection for Prompt Fragment -->
      <CollapseTransition :enter-duration="215" :leave-duration="175">
        <div v-if="presetKind === 'prompt_fragment'">
          <div class="rounded-xl border border-slate-700/60 bg-[#1B2336] p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-medium text-slate-200">
            勾选包含分区 ({{ selectedFragmentZones.length }}/8)
          </span>
          <div class="flex items-center gap-1.5 text-[10px]">
            <button
              type="button"
              class="text-emerald-400 hover:text-emerald-300"
              @click="selectNonEmptyZones"
            >
              非空区
            </button>
            <span class="text-slate-600">|</span>
            <button
              type="button"
              class="text-slate-400 hover:text-slate-200"
              @click="selectPositiveZones"
            >
              仅正面
            </button>
            <span class="text-slate-600">|</span>
            <button
              type="button"
              class="text-slate-400 hover:text-slate-200"
              @click="selectAllZones"
            >
              全选
            </button>
          </div>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="zone in editor.profile.zones"
            :key="zone.id"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors"
            :class="
              selectedFragmentZones.includes(zone.id)
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                : 'border-slate-700/70 bg-[#0F172A]/60 text-slate-400 hover:text-slate-200'
            "
            @click="toggleFragmentZone(zone.id)"
          >
            <span
              class="h-1.5 w-1.5 rounded-full"
              :class="getZoneAccent(zone.accentToken).dot"
            />
            <span>{{ zone.label }}</span>
            <span class="font-mono text-[10px] opacity-75">
              ({{ editor.doc.tracks[zone.id].items.length }})
            </span>
          </button>
        </div>
          </div>
        </div>
      </CollapseTransition>

      <!-- Meta Fields -->
      <div class="space-y-2.5">
        <div class="space-y-1">
          <label for="preset-name-input" class="block text-[11px] text-slate-300">
            预设名称
          </label>
          <input
            id="preset-name-input"
            v-model="presetName"
            type="text"
            placeholder="例如：黄金时刻赛璐璐立绘 / 通用高画质起手"
            class="w-full rounded-lg border border-slate-600/70 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            @keydown.enter.prevent="handleSavePreset"
          />
        </div>

        <div class="space-y-1">
          <label for="preset-desc-input" class="block text-[11px] text-slate-300">
            说明备注（可选）
          </label>
          <textarea
            id="preset-desc-input"
            v-model="presetDesc"
            rows="2"
            placeholder="记录适用画风、角色类型或组合建议..."
            class="w-full rounded-lg border border-slate-700/70 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none resize-none"
          />
        </div>

        <div class="space-y-1">
          <label for="preset-tags-input" class="block text-[11px] text-slate-300">
            分类标签（逗号或空格分隔，可选）
          </label>
          <input
            id="preset-tags-input"
            v-model="presetTagsInput"
            type="text"
            placeholder="例如：赛璐璐, 竖图, 夜景"
            class="w-full rounded-lg border border-slate-700/70 bg-[#0F172A] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <button
          type="button"
          class="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#22C55E] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-emerald-400"
          @click="handleSavePreset"
        >
          <BookmarkPlus class="h-3.5 w-3.5 shrink-0" />
          <span>保存到本地预设库</span>
        </button>
      </div>
    </aside>

    <!-- Right Main: Preset Library Browser -->
    <main
      class="pc-pane-center flex flex-1 flex-col min-h-0 bg-[#0F172A] overflow-hidden"
      aria-label="预设配方库列表"
    >
      <!-- Search & Filter Bar -->
      <div
        class="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-700/60 bg-[#11192C] px-4 py-2.5"
      >
        <div class="relative flex-1 min-w-52 max-w-md">
          <Search
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
          />
          <input
            v-model="searchQuery"
            type="search"
            placeholder="搜索预设名称、备注、标签或内置 Tag..."
            class="w-full rounded-lg border border-slate-700/80 bg-[#0F172A] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div class="flex items-center gap-1 rounded-lg border border-slate-700/60 bg-[#0F172A] p-0.5 text-[11px]">
          <button
            v-for="opt in [
              { id: 'all', label: `全部 (${workspace.presets.length})` },
              {
                id: 'full_recipe',
                label: `完整方案 (${workspace.presets.filter((p) => p.kind === 'full_recipe').length})`,
              },
              {
                id: 'prompt_fragment',
                label: `提示词片段 (${workspace.presets.filter((p) => p.kind === 'prompt_fragment').length})`,
              },
            ] as const"
            :key="opt.id"
            type="button"
            class="rounded-md px-2.5 py-1 font-medium transition-colors"
            :class="
              filterKind === opt.id
                ? 'bg-[#1E293B] text-slate-100 border border-slate-600/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            "
            @click="filterKind = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Preset Cards Grid -->
      <div class="flex-1 overflow-y-auto pc-scroll p-4">
        <div
          v-if="filteredPresets.length === 0"
          class="rounded-xl border border-dashed border-slate-700/70 bg-[#1B2336]/50 p-8 text-center space-y-2"
        >
          <Sparkles class="h-8 w-8 text-slate-500 mx-auto" />
          <h3 class="text-sm font-semibold text-slate-200">
            {{ workspace.presets.length === 0 ? '预设配方库为空' : '未找到匹配的预设配方' }}
          </h3>
          <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            {{
              workspace.presets.length === 0
                ? '你可以在左侧将当前编辑区的常用词组保存为「提示词片段」，或将整套提示词与 ComfyUI 生图参数绑定保存为「完整方案」。'
                : '请尝试更换搜索关键词或切换类型筛选。'
            }}
          </p>
        </div>

        <TransitionGroup
          v-else
          name="pc-card-list"
          tag="div"
          class="grid grid-cols-1 xl:grid-cols-2 gap-3"
        >
          <article
            v-for="preset in filteredPresets"
            :key="preset.id"
            class="flex flex-col justify-between rounded-xl border border-slate-700/60 bg-[#1B2336] p-3.5 space-y-3 hover:border-slate-600 transition-colors"
          >
            <div class="space-y-2">
              <!-- Card Header -->
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 space-y-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span
                      class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium shrink-0"
                      :class="
                        preset.kind === 'full_recipe'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                      "
                    >
                      <PackageCheck v-if="preset.kind === 'full_recipe'" class="h-3 w-3" />
                      <Layers v-else class="h-3 w-3" />
                      <span>{{ preset.kind === 'full_recipe' ? '完整方案' : '提示词片段' }}</span>
                    </span>
                    <h3 class="text-sm font-semibold text-slate-100 truncate">
                      {{ preset.name }}
                    </h3>
                  </div>

                  <p v-if="preset.description" class="text-xs text-slate-400 leading-relaxed">
                    {{ preset.description }}
                  </p>
                </div>

                <span class="font-mono text-[10px] text-slate-400 shrink-0">
                  {{ countPresetTokens(preset) }} 词块
                </span>
              </div>

              <!-- User Tags -->
              <div v-if="preset.tags && preset.tags.length > 0" class="flex flex-wrap gap-1">
                <span
                  v-for="tag in preset.tags"
                  :key="tag"
                  class="rounded-full bg-[#0F172A] border border-slate-700/70 px-2 py-0.5 text-[10px] text-slate-300"
                >
                  #{{ tag }}
                </span>
              </div>

              <!-- Bound ComfyGenParams Strip -->
              <div
                v-if="preset.params"
                class="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/25 bg-[#0F172A]/80 px-2.5 py-1.5 font-mono text-[10px] text-slate-300"
              >
                <SlidersHorizontal class="h-3 w-3 text-emerald-400 shrink-0" />
                <span class="text-emerald-300">
                  {{ preset.params.width }}×{{ preset.params.height }}
                </span>
                <span class="text-slate-600">|</span>
                <span>{{ preset.params.steps }} steps</span>
                <span class="text-slate-600">|</span>
                <span>CFG {{ preset.params.cfg }}</span>
                <span class="text-slate-600">|</span>
                <span class="text-sky-300">{{ preset.params.sampler }}</span>
                <span class="text-slate-600">/</span>
                <span>{{ preset.params.scheduler }}</span>
                <span class="text-slate-600">|</span>
                <span>denoise {{ preset.params.denoise }}</span>
              </div>

              <!-- Included Zones Summary -->
              <div class="flex flex-wrap items-center gap-1.5">
                <span
                  v-for="zId in getPresetNonEmptyZones(preset)"
                  :key="zId"
                  class="rounded border border-slate-700/70 bg-[#0F172A]/60 px-1.5 py-0.5 text-[10px] text-slate-300"
                >
                  {{ getZoneLabel(zId) }} ({{ preset.doc.tracks[zId]?.items.length ?? 0 }})
                </span>
                <button
                  type="button"
                  class="text-[10px] text-emerald-400 hover:text-emerald-300 ml-auto"
                  @click="
                    expandedPresetId = expandedPresetId === preset.id ? null : preset.id
                  "
                >
                  {{ expandedPresetId === preset.id ? '收起词条' : '预览词条' }}
                </button>
              </div>

              <!-- Expandable Token Preview -->
              <CollapseTransition :enter-duration="200" :leave-duration="165">
                <div v-if="expandedPresetId === preset.id">
                  <div
                    class="rounded-lg border border-slate-700/60 bg-[#0F172A]/80 p-2.5 space-y-1.5 max-h-40 overflow-y-auto pc-scroll"
                  >
                    <div
                      v-for="zId in getPresetNonEmptyZones(preset)"
                      :key="zId"
                      class="text-[11px]"
                    >
                      <span class="font-medium text-slate-400 mr-1.5">
                        [{{ getZoneLabel(zId) }}]
                      </span>
                      <span class="font-mono text-slate-200 break-words">
                        {{ formatZoneTokensPreview(preset, zId) }}
                      </span>
                    </div>
                  </div>
                </div>
              </CollapseTransition>
            </div>

            <!-- Action Footer -->
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/50 pt-2.5">
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md bg-[#22C55E] px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-emerald-400 transition-colors"
                  :title="
                    preset.kind === 'full_recipe'
                      ? '覆盖当前提示词轨道并同步套用绑定参数'
                      : '覆盖预设所包含的提示词分区（不修改生图参数）'
                  "
                  @click="handleApply(preset, 'replace')"
                >
                  <Replace class="h-3 w-3 shrink-0" />
                  <span>覆盖套用</span>
                </button>

                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md border border-slate-600 bg-[#1E293B] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-400/60 hover:text-emerald-300 transition-colors"
                  title="保留现有词条，将预设中的词块追加合并进对应分区（自动跳过区内重复词）"
                  @click="handleApply(preset, 'append')"
                >
                  <Plus class="h-3 w-3 shrink-0" />
                  <span>追加词条</span>
                </button>
              </div>

              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="rounded border border-slate-700 bg-[#1E293B] p-1 text-slate-400 hover:border-slate-500 hover:text-slate-100"
                  title="导出该预设为单项 JSON 文件"
                  @click="handleExportSingle(preset)"
                >
                  <Download class="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  class="rounded border p-1 transition-colors"
                  :class="
                    confirmDeleteId === preset.id
                      ? 'border-red-500 bg-red-500/20 text-red-200'
                      : 'border-slate-700 bg-[#1E293B] text-slate-400 hover:border-red-500/50 hover:text-red-300'
                  "
                  :title="confirmDeleteId === preset.id ? '再次点击确认删除' : '删除预设'"
                  @click="handleDelete(preset)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </article>
        </TransitionGroup>
      </div>
    </main>
  </div>
</template>
