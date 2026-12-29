<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ChevronRight,
  Folder,
  FolderOpen,
  Sparkles,
  Plus,
  Ban,
  Check,
  Undo2,
  Flame,
  Search,
  X,
} from 'lucide-vue-next'
import { getZonePolarity, type ConflictReason, type ZonePolarity } from '@/core'
import { useEditorStore } from '@/stores/editor'
import type { CatalogTreeFolder, CatalogTreeLeaf } from '@/utils/catalogTree'
import {
  animateTagRecallFlight,
  animateTagSelectFlight,
  captureTokenOriginRect,
} from '@/utils/tagFlight'
import { formatFrequencyHeat, getZoneAccent } from '@/utils/zoneTheme'
import CollapseTransition from './common/CollapseTransition.vue'

defineOptions({ name: 'CatalogTreeNode' })

const props = defineProps<{
  folder: CatalogTreeFolder
  depth: number
  expandedIds: Set<string>
  zhOnly: boolean
}>()

const emit = defineEmits<{
  toggle: [folderId: string]
}>()

const editor = useEditorStore()

const PAGE_SIZE = 60
const PAGE_STEP = 80

const pageLimit = ref(PAGE_SIZE)
const localFilter = ref('')

const isExpanded = computed(() => props.expandedIds.has(props.folder.id))

// Reset pagination when folder collapses or zhOnly changes
watch([isExpanded, () => props.zhOnly], ([expanded]) => {
  if (!expanded) {
    pageLimit.value = PAGE_SIZE
    localFilter.value = ''
  }
})

const polarity = computed<ZonePolarity>(() =>
  getZonePolarity(editor.profile, props.folder.zoneId) ?? 'positive',
)

const zoneTokenCount = computed(() =>
  props.folder.kind === 'zone'
    ? (editor.doc.tracks[props.folder.zoneId]?.items.length ?? 0)
    : 0,
)

interface ResolvedLeaf {
  leaf: CatalogTreeLeaf
  leafPolarity: ZonePolarity
  selected: boolean
  disabled: boolean
  conflictReasons: ConflictReason[]
}

const resolvedLeavesView = computed<{
  visible: ResolvedLeaf[]
  totalAvailable: number
  selectedCount: number
  hiddenNonZhCount: number
}>(() => {
  if (!isExpanded.value || !props.folder.leaves || props.folder.leaves.length === 0) {
    return {
      visible: [],
      totalAvailable: 0,
      selectedCount: 0,
      hiddenNonZhCount: 0,
    }
  }

  const leaves = props.folder.leaves
  const positiveSelected = editor.selectedTagKeysByPolarity.positive
  const negativeSelected = editor.selectedTagKeysByPolarity.negative
  const conflictResult = editor.catalogConflictResult
  const conflictById = conflictResult.byId
  const folderPolarity = polarity.value
  const isMixedPolarityFolder = props.folder.kind === 'nsfw_group'
  const filterQ = localFilter.value.trim().toLowerCase()
  const filterQUnderscore = filterQ.replace(/\s+/g, '_')

  const visible: ResolvedLeaf[] = []
  let totalAvailable = 0
  let selectedCount = 0
  let hiddenNonZhCount = 0

  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i]!

    if (props.zhOnly && !leaf.zh) {
      hiddenNonZhCount += 1
      continue
    }

    if (filterQ) {
      const tl = leaf.tag.toLowerCase()
      const zl = leaf.zh ? leaf.zh.toLowerCase() : ''
      if (
        tl.indexOf(filterQUnderscore) === -1 &&
        tl.indexOf(filterQ) === -1 &&
        (zl.length === 0 || zl.indexOf(filterQ) === -1)
      ) {
        continue
      }
    }

    const leafPolarity: ZonePolarity = isMixedPolarityFolder
      ? (getZonePolarity(editor.profile, leaf.zoneId) ?? 'positive')
      : folderPolarity

    // Rule 1: Already selected in same polarity -> stay visible in gray & clickable to recall
    const selectedSet = leafPolarity === 'negative' ? negativeSelected : positiveSelected
    const selected = Boolean(leaf.normalizedKey && selectedSet.has(leaf.normalizedKey))
    if (selected) {
      selectedCount += 1
    }

    totalAvailable += 1
    if (visible.length >= pageLimit.value) {
      continue
    }

    // Rule 2: Full-catalog conflict lock evaluation (curated + built-in 129k O(1) rules)
    let disabled = false
    let conflictReasons: ConflictReason[] = []

    if (!selected) {
      if (leaf.curatedEntry) {
        const st = conflictById.get(leaf.curatedEntry.id)
        if (st?.state === 'conflicted_disabled') {
          disabled = true
          conflictReasons = st.conflictReasons
        }
      } else if (leaf.normalizedKey) {
        const evalState = conflictResult.evaluateTag(leaf.normalizedKey, leafPolarity)
        if (evalState.state === 'conflicted_disabled') {
          disabled = true
          conflictReasons = evalState.conflictReasons
        }
      }
    }

    visible.push({ leaf, leafPolarity, selected, disabled, conflictReasons })
  }

  return {
    visible,
    totalAvailable,
    selectedCount,
    hiddenNonZhCount,
  }
})

const remainingCount = computed(() =>
  Math.max(0, resolvedLeavesView.value.totalAvailable - resolvedLeavesView.value.visible.length),
)

const showInlineFilter = computed(
  () =>
    isExpanded.value &&
    Boolean(props.folder.leaves && props.folder.leaves.length > 60),
)

const MUTEX_GROUP_LABELS: Record<string, string> = {
  era_tag: '画风年代',
  era_year: '年份标签',
  girl_count: '女性人数',
  boy_count: '男性人数',
  other_count: '其他人数',
  solo_mode: '单人/群体模式',
  shot_framing: '景别构图',
  camera_angle: '机位角度',
  coloring_style: '上色/媒介风格',
  line_finish: '线条质感',
  hair_length: '发长',
  hair_color: '发色',
  hair_binding: '发型/扎发',
  eye_color: '瞳色',
  eye_open_state: '眼部开合',
  gaze_direction: '视线方向',
  breast_size: '胸围体型',
  skin_tone: '肤色',
  nudity_state: '裸露状态',
  outfit_main: '主体服饰',
  expression_mood: '表情神态',
  mouth_state: '嘴部状态',
  body_pose: '全身姿态',
  lying_orientation: '躺卧朝向',
  scene_setting: '场景/纯色背景',
  location: '具体地点',
  time_of_day: '时段',
  weather: '天气',
  season: '季节',
  censor_mode: '审查/去码模式',
  rating_level: '内容分级',
}

function formatConflictTooltip(reasons: ConflictReason[]): string {
  if (reasons.length === 0) return '与当前已选词条冲突'
  const lines = reasons.map((r) => {
    const label = r.zh ? `${r.zh} (${r.tag})` : r.tag
    if (r.reasonType === 'mutex') {
      const groupName = (r.mutexGroup && MUTEX_GROUP_LABELS[r.mutexGroup]) || r.mutexGroup || '互斥组'
      return `同组互斥 [${groupName}]: ${label}`
    }
    return `显式冲突: ${label}`
  })
  return `已禁用 — ${lines.join('；')}。将冲突词静音 (Mute) 或删除即可解锁。`
}

function getLeafTitle(item: ResolvedLeaf): string {
  if (item.disabled) {
    return formatConflictTooltip(item.conflictReasons)
  }
  const { leaf } = item
  if (item.selected) {
    const label = leaf.zh ? `${leaf.zh} (${leaf.tag})` : leaf.tag
    return `已选中「${label}」· 点击收回该词条`
  }
  const zoneLabel = editor.profile.zones.find((z) => z.id === leaf.zoneId)?.label
  const parts: string[] = [leaf.tag]
  if (leaf.zh) parts.push(leaf.zh)
  if (leaf.desc) parts.push(leaf.desc)
  if (props.folder.kind === 'nsfw_group' && zoneLabel) {
    parts.push(`归入「${zoneLabel}」`)
  }
  if (leaf.frequency > 0) parts.push(`热度 ${formatFrequencyHeat(leaf.frequency)}`)
  return parts.join(' · ')
}

function handlePickLeaf(item: ResolvedLeaf, event: MouseEvent) {
  if (item.disabled) return
  const btnEl = event.currentTarget as HTMLElement | null
  const flyLabel = item.leaf.zh || item.leaf.tag
  const flySub = item.leaf.zh ? item.leaf.tag : undefined

  if (item.selected) {
    const loc = editor.findTagTokenLocation(item.leaf.normalizedKey, item.leafPolarity)
    const fromRect = captureTokenOriginRect(
      loc?.tokenId ?? null,
      loc?.zoneId ?? item.leaf.zoneId,
    )
    const recalled = editor.recallTagByKey(item.leaf.normalizedKey, item.leafPolarity)
    if (recalled) {
      animateTagRecallFlight(fromRect, btnEl, flyLabel, flySub)
    }
    return
  }

  const added = editor.addCatalogTag(item.leaf.zoneId, {
    raw: item.leaf.tag,
    zh: item.leaf.zh || undefined,
    curatedEntry: item.leaf.curatedEntry,
    isArtistTag: item.leaf.category === 'artist',
  })
  if (added) {
    void animateTagSelectFlight(btnEl, added.id, item.leaf.zoneId, flyLabel, flySub)
  }
}

function handleToggle() {
  emit('toggle', props.folder.id)
}

function handleLoadMore() {
  pageLimit.value += PAGE_STEP
}

function formatCount(n: number): string {
  return n.toLocaleString()
}
</script>

<template>
  <div class="select-none">
    <!-- Folder Row -->
    <button
      type="button"
      :aria-expanded="isExpanded"
      class="group flex w-full items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors duration-150"
      :class="
        folder.kind === 'zone'
          ? isExpanded
            ? 'bg-[#1B2336] text-slate-100 border border-slate-700/70'
            : 'bg-[#161F34]/80 text-slate-200 border border-slate-700/40 hover:border-slate-600/80 hover:bg-[#1B2336]'
          : isExpanded
            ? 'bg-[#1B2336]/90 text-slate-100'
            : 'text-slate-300 hover:bg-[#1B2336]/60 hover:text-slate-100'
      "
      @click="handleToggle"
    >
      <span class="flex items-center gap-1.5 min-w-0 flex-1">
        <ChevronRight
          class="h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out"
          :class="
            isExpanded
              ? 'rotate-90 text-slate-300'
              : 'text-slate-500 group-hover:text-slate-300'
          "
        />

        <!-- Folder icon by node kind -->
        <template v-if="folder.kind === 'zone'">
          <span
            class="h-2 w-2 rounded-full shrink-0"
            :class="getZoneAccent(folder.accentToken).dot"
          />
          <FolderOpen
            v-if="isExpanded"
            class="h-3.5 w-3.5 shrink-0 text-emerald-400/90"
          />
          <Folder
            v-else
            class="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-slate-300"
          />
        </template>
        <template v-else-if="folder.kind === 'curated_root'">
          <Sparkles class="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        </template>
        <template v-else-if="folder.kind === 'nsfw_group'">
          <FolderOpen
            v-if="isExpanded"
            class="h-3.5 w-3.5 shrink-0 text-rose-400"
          />
          <Folder
            v-else
            class="h-3.5 w-3.5 shrink-0 text-rose-400/75 group-hover:text-rose-300"
          />
        </template>
        <template v-else>
          <FolderOpen
            v-if="isExpanded"
            class="h-3.5 w-3.5 shrink-0 text-sky-400/85"
          />
          <Folder
            v-else
            class="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-slate-300"
          />
        </template>

        <span
          class="truncate"
          :class="
            folder.kind === 'zone'
              ? 'text-xs font-semibold'
              : folder.kind === 'curated_root'
                ? 'text-[11px] font-semibold text-emerald-300'
                : 'text-[11px] font-medium'
          "
        >
          {{ folder.label }}
        </span>
      </span>

      <span class="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
        <span
          v-if="folder.kind === 'zone' && zoneTokenCount > 0"
          class="rounded-full bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.2 text-emerald-300"
          title="当前轨道已选词条数"
        >
          {{ zoneTokenCount }}
        </span>
        <span class="text-slate-500 group-hover:text-slate-400">
          {{ formatCount(folder.totalCount) }}
        </span>
      </span>
    </button>

    <!-- Expanded Branch Children or Leaf Tag Chips -->
    <CollapseTransition :enter-duration="210" :leave-duration="175">
      <div v-if="isExpanded">
        <div class="pt-1">
          <div
            class="border-l border-slate-700/55 space-y-1"
            :class="depth >= 2 ? 'ml-1.5 pl-1.5' : 'ml-2.5 pl-2'"
          >
      <!-- Nested Subfolders -->
      <template v-if="folder.children && folder.children.length > 0">
        <CatalogTreeNode
          v-for="child in folder.children"
          :key="child.id"
          :folder="child"
          :depth="depth + 1"
          :expanded-ids="expandedIds"
          :zh-only="zhOnly"
          @toggle="emit('toggle', $event)"
        />
      </template>

      <!-- Leaf Tag Chips -->
      <template v-else-if="folder.leaves">
        <!-- Optional Category Summary Banner (e.g., for NSFW categorized groups) -->
        <p
          v-if="folder.summary"
          class="mb-1.5 rounded border border-rose-500/20 bg-rose-500/5 px-2 py-1 text-[10px] leading-relaxed text-slate-400"
        >
          {{ folder.summary }}
        </p>

        <!-- Inline mini filter for large folders -->
        <div
          v-if="showInlineFilter"
          class="relative mb-1.5"
        >
          <Search class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-500" />
          <input
            v-model="localFilter"
            type="text"
            autocomplete="off"
            spellcheck="false"
            :placeholder="`在「${folder.label}」内快速过滤...`"
            class="w-full rounded border border-slate-700/70 bg-[#0F172A] py-1 pl-6.5 pr-6 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none"
          />
          <button
            v-if="localFilter"
            type="button"
            class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-200"
            aria-label="清空目录内过滤"
            @click="localFilter = ''"
          >
            <X class="h-3 w-3" />
          </button>
        </div>

        <div
          v-if="resolvedLeavesView.visible.length === 0"
          class="rounded border border-dashed border-slate-700/60 bg-[#0F172A]/40 px-2.5 py-1.5 text-[11px] text-slate-500"
        >
          <template v-if="localFilter">
            本目录下未找到匹配「{{ localFilter }}」的词条
          </template>
          <template v-else-if="zhOnly && resolvedLeavesView.hiddenNonZhCount > 0">
            本目录有 {{ resolvedLeavesView.hiddenNonZhCount.toLocaleString() }} 条纯英文词条（关闭「仅中文」可显示）
          </template>
          <template v-else>
            本目录词条已全部选入右侧轨道（删除后自动恢复）
          </template>
        </div>

        <div v-else class="space-y-1.5 pb-1">
          <div class="flex flex-wrap gap-1">
            <button
              v-for="item in resolvedLeavesView.visible"
              :key="item.leaf.key"
              type="button"
              :disabled="item.disabled"
              :aria-disabled="item.disabled ? 'true' : undefined"
              :aria-pressed="item.selected ? 'true' : 'false'"
              :title="getLeafTitle(item)"
              class="group relative inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left transition-all duration-150"
              :class="
                item.disabled
                  ? 'border-red-500/65 bg-red-950/45 text-red-300 cursor-not-allowed'
                  : item.selected
                    ? 'border-slate-700/60 bg-[#141B2D]/85 text-slate-400 opacity-65 hover:opacity-100 hover:border-slate-500/80 hover:bg-[#1E293B] hover:text-slate-200'
                    : `border-slate-700/70 bg-[#1E293B] text-slate-100 ${getZoneAccent(folder.accentToken).hoverBorder} hover:bg-[#273449]`
              "
              @click="handlePickLeaf(item, $event)"
            >
              <Ban
                v-if="item.disabled"
                class="h-2.5 w-2.5 shrink-0 text-red-400"
              />
              <template v-else-if="item.selected">
                <Check class="h-2.5 w-2.5 shrink-0 text-slate-400 group-hover:hidden" />
                <Undo2 class="hidden h-2.5 w-2.5 shrink-0 text-slate-200 group-hover:inline-block" />
              </template>
              <Plus
                v-else
                class="h-2.5 w-2.5 shrink-0 text-slate-400 transition-colors group-hover:text-emerald-400"
              />
              <span
                class="text-[11px] font-medium min-w-0 whitespace-nowrap truncate"
                :class="[
                  item.disabled ? 'line-through text-red-300' : '',
                  !item.leaf.zh && !item.disabled && !item.selected ? 'font-mono text-slate-200' : '',
                  !item.leaf.zh && (item.disabled || item.selected) ? 'font-mono' : '',
                ]"
              >
                {{ item.leaf.zh || item.leaf.tag }}
              </span>
              <span
                v-if="item.leaf.zh"
                class="font-mono text-[10px] min-w-0 whitespace-nowrap truncate max-w-[140px]"
                :class="item.disabled ? 'text-red-400/80' : 'text-slate-400'"
              >
                {{ item.leaf.tag }}
              </span>
              <span
                v-else-if="item.leaf.frequency > 0"
                class="inline-flex items-center gap-0.5 font-mono text-[9px] shrink-0"
                :class="item.disabled ? 'text-red-400/70' : 'text-slate-500'"
              >
                <Flame
                  class="h-2.5 w-2.5"
                  :class="item.disabled ? 'text-red-400/70' : 'text-amber-500/60'"
                />
                {{ formatFrequencyHeat(item.leaf.frequency) }}
              </span>
            </button>
          </div>

          <!-- Incremental Pagination Footer -->
          <div
            v-if="remainingCount > 0 || resolvedLeavesView.selectedCount > 0"
            class="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-slate-500 font-mono"
          >
            <button
              v-if="remainingCount > 0"
              type="button"
              class="rounded border border-slate-700/70 bg-[#161F34] px-2 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500/60 hover:bg-[#1B2336] transition-colors"
              @click="handleLoadMore"
            >
              加载更多 (+{{ Math.min(PAGE_STEP, remainingCount) }} / 剩余 {{ remainingCount.toLocaleString() }})
            </button>
            <span v-else />
            <span v-if="resolvedLeavesView.selectedCount > 0" class="text-slate-400">
              已选 {{ resolvedLeavesView.selectedCount }}（点击灰词可收回）
            </span>
          </div>
        </div>
      </template>
          </div>
        </div>
      </div>
    </CollapseTransition>
  </div>
</template>
