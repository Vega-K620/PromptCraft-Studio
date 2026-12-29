<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Search,
  X,
  Plus,
  Ban,
  Check,
  Undo2,
  CheckCircle2,
  CornerDownLeft,
  Flame,
  Info,
  Loader2,
  AlertCircle,
  FolderTree,
  ChevronsDownUp,
  Languages,
  ShieldAlert,
  Lock,
  EyeOff,
} from 'lucide-vue-next'
import {
  getZonePolarity,
  normalizeTagKey,
  type ConflictReason,
  type DanbooruTagCategory,
  type ProfileQuickTagItem,
  type ZoneId,
} from '@/core'
import { useAppStore } from '@/stores/app'
import { useCatalogStore } from '@/stores/catalog'
import { useEditorStore } from '@/stores/editor'
import type { CatalogSearchResultItem } from '@/utils/catalogSearch'
import {
  animateTagRecallFlight,
  animateTagSelectFlight,
  captureTokenOriginRect,
} from '@/utils/tagFlight'
import { formatFrequencyHeat, getZoneAccent } from '@/utils/zoneTheme'
import CollapseTransition from './common/CollapseTransition.vue'
import CatalogTreeNode from './CatalogTreeNode.vue'

const app = useAppStore()
const catalog = useCatalogStore()
const editor = useEditorStore()

const customTargetZone = ref<ZoneId>('quality')

// Default: ALL folders collapsed to keep navigation clean & compact
const expandedFolderIds = ref<Set<string>>(new Set())
const zhOnlyFilter = ref(false)

function toggleTreeFolder(folderId: string) {
  const next = new Set(expandedFolderIds.value)
  if (next.has(folderId)) {
    next.delete(folderId)
  } else {
    next.add(folderId)
    // Sync activeCatalogZoneId & custom target zone when opening a zone folder
    if (folderId.startsWith('zone:')) {
      const zoneId = folderId.slice(5) as ZoneId
      editor.activeCatalogZoneId = zoneId
      customTargetZone.value = zoneId
    }
  }
  expandedFolderIds.value = next
}

function collapseAllFolders() {
  if (expandedFolderIds.value.size === 0) return
  expandedFolderIds.value = new Set()
}

const effectiveCustomZone = computed<ZoneId>({
  get: () => customTargetZone.value,
  set: (val) => {
    customTargetZone.value = val
  },
})

const isSearching = computed(() => editor.searchQuery.trim().length > 0)

function getZoneLabel(zoneId: ZoneId): string {
  return editor.profile.zones.find((z) => z.id === zoneId)?.label ?? zoneId
}

const SEARCH_CATEGORY_FILTERS: readonly { id: DanbooruTagCategory | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'general', label: '通用' },
  { id: 'artist', label: '画师' },
  { id: 'character', label: '角色' },
  { id: 'copyright', label: '作品' },
  { id: 'meta', label: '元标签' },
]

function getCategoryLabel(cat: DanbooruTagCategory): string {
  const map: Record<DanbooruTagCategory, string> = {
    general: '通用',
    artist: '画师',
    character: '角色',
    copyright: '作品',
    meta: '元标签',
    quality: '画质',
  }
  return map[cat] ?? cat
}

const formattedCatalogCount = computed(() => {
  const count = catalog.danbooruIndex.length
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万`
  }
  return count.toLocaleString()
})

const searchPlaceholder = computed(() =>
  catalog.loaded && catalog.danbooruIndex.length > 0
    ? `搜索 ${formattedCatalogCount.value} 条中英词库 / 画师 / 角色（回车自定义）`
    : '中英搜索词库 / 别名 / 自定义 Tag（回车添加）',
)

function getZoneShortLabel(zoneId: ZoneId): string {
  const shortMap: Record<ZoneId, string> = {
    quality: '画质年代',
    subject: '人数景别',
    artist_style: '画师画风',
    character: '角色作品',
    appearance: '外貌服饰',
    action_expression: '动作表情',
    scene_lighting: '场景光影',
    negative: '负面提示',
  }
  return shortMap[zoneId]
}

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

function formatShortConflict(reasons: ConflictReason[]): string {
  const first = reasons[0]
  if (!first) return '冲突锁定'
  const label = first.zh ? `${first.zh}` : first.tag
  return reasons.length > 1 ? `冲突: ${label} 等${reasons.length}项` : `冲突: ${label}`
}

function handlePickSearchResult(
  item: CatalogSearchResultItem<ZoneId>,
  event: MouseEvent,
) {
  if (item.state === 'conflicted_disabled') return
  const btnEl = event.currentTarget as HTMLElement | null
  const flyLabel = item.entry.zh || item.entry.tag
  const flySub = item.entry.zh ? item.entry.tag : undefined

  if (item.state === 'selected_hidden') {
    const polarity = getZonePolarity(editor.profile, item.targetZoneId) ?? 'positive'
    const loc = editor.findTagTokenLocation(item.normalizedKey, polarity)
    const fromRect = captureTokenOriginRect(
      loc?.tokenId ?? null,
      loc?.zoneId ?? item.targetZoneId,
    )
    const recalled = editor.recallTagByKey(item.normalizedKey, polarity)
    if (recalled) {
      animateTagRecallFlight(fromRect, btnEl, flyLabel, flySub)
    }
    return
  }

  const added = editor.addCatalogTag(item.targetZoneId, {
    raw: item.entry.tag,
    zh: item.entry.zh || undefined,
    isArtistTag: item.entry.category === 'artist',
  })
  if (added) {
    void animateTagSelectFlight(btnEl, added.id, item.targetZoneId, flyLabel, flySub)
  }
}

function isQuickTagSelected(q: ProfileQuickTagItem<ZoneId>): boolean {
  const polarity = getZonePolarity(editor.profile, q.zoneId) ?? 'positive'
  const key = normalizeTagKey(q.raw, editor.syntaxOptions.preserveUnderscoreWhitelist)
  if (!key) return false
  return editor.selectedTagKeysByPolarity[polarity].has(key)
}

function handlePickQuickTag(q: ProfileQuickTagItem<ZoneId>, event: MouseEvent) {
  const btnEl = event.currentTarget as HTMLElement | null
  const polarity = getZonePolarity(editor.profile, q.zoneId) ?? 'positive'
  const key = normalizeTagKey(q.raw, editor.syntaxOptions.preserveUnderscoreWhitelist)
  const flyLabel = q.zh || q.raw
  const flySub = q.zh ? q.raw : undefined

  if (key && editor.selectedTagKeysByPolarity[polarity].has(key)) {
    const loc = editor.findTagTokenLocation(key, polarity)
    const fromRect = captureTokenOriginRect(loc?.tokenId ?? null, loc?.zoneId ?? q.zoneId)
    const recalled = editor.recallTagByKey(key, polarity)
    if (recalled) {
      animateTagRecallFlight(fromRect, btnEl, flyLabel, flySub)
    }
    return
  }

  const added = editor.addTagToken(q.zoneId, { raw: q.raw, zh: q.zh })
  if (added) {
    void animateTagSelectFlight(btnEl, added.id, q.zoneId, flyLabel, flySub)
  }
}

function handleAddCustomTag() {
  const raw = editor.searchQuery.trim()
  if (!raw) return
  const added = editor.addTagToken(effectiveCustomZone.value, { raw })
  if (added) {
    editor.searchQuery = ''
  }
}
</script>

<template>
  <aside
    class="flex h-full flex-col border-r border-slate-700/60 bg-[#131B2E] min-h-0"
    aria-label="智能备选词库"
  >
    <!-- Top: Global Bilingual Fuzzy Search + Custom Add / Tree Toolbar -->
    <div class="shrink-0 border-b border-slate-700/50 p-3 space-y-2 bg-[#161F34]">
      <div class="relative">
        <Search
          class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
        />
        <input
          id="catalog-search-input"
          v-model="editor.searchQuery"
          type="text"
          autocomplete="off"
          spellcheck="false"
          aria-label="中英文词库搜索或输入自定义 Tag"
          :placeholder="searchPlaceholder"
          class="w-full rounded-lg border border-slate-600/70 bg-[#0F172A] py-2 pl-8.5 pr-12 text-xs text-slate-100 placeholder:text-slate-400 transition-colors duration-150 focus:border-emerald-400/80 focus:outline-none"
          @keydown.enter.prevent="handleAddCustomTag"
          @keydown.esc.stop="editor.searchQuery = ''"
        />
        <kbd
          v-if="!editor.searchQuery"
          class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-700/80 bg-[#1B2336] px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
        >
          /
        </kbd>
        <button
          v-else
          type="button"
          class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          aria-label="清空搜索词"
          title="清空搜索 (Esc)"
          @click="editor.searchQuery = ''"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Mode A / Mode B Controls Transition -->
      <Transition name="pc-tab-swap" mode="out-in">
      <!-- Mode A Controls: Custom Tag Quick Add + Category Filters -->
      <div v-if="isSearching" key="search-controls" class="space-y-1.5">
        <div
          class="flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-[#0F172A]/90 px-2 py-1.5"
        >
          <select
            v-model="effectiveCustomZone"
            aria-label="自定义词条目标分区"
            class="rounded border border-slate-700 bg-[#1E293B] px-1.5 py-1 text-[11px] text-slate-200 focus:border-emerald-400 focus:outline-none shrink-0"
          >
            <option
              v-for="z in editor.profile.zones"
              :key="z.id"
              :value="z.id"
            >
              {{ getZoneShortLabel(z.id) }}
            </option>
          </select>
          <button
            type="button"
            class="flex flex-1 min-w-0 items-center justify-between gap-1.5 rounded bg-emerald-500/15 border border-emerald-500/35 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors duration-150"
            @click="handleAddCustomTag"
          >
            <span class="truncate">
              添加自定义 <code class="font-mono text-emerald-200">{{ editor.searchQuery.trim() }}</code>
            </span>
            <CornerDownLeft class="h-3 w-3 shrink-0" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1" role="group" aria-label="按 Danbooru 词条类别筛选">
          <button
            v-for="cat in SEARCH_CATEGORY_FILTERS"
            :key="cat.id"
            type="button"
            class="rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors duration-150"
            :class="
              editor.searchCategoryFilter === cat.id
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700/60 bg-[#0F172A]/70 text-slate-400 hover:border-slate-500/80 hover:text-slate-200'
            "
            @click="editor.searchCategoryFilter = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>
      </div>

      <!-- Mode B Controls: Compact File-Tree Explorer Toolbar -->
      <div v-else key="tree-controls" class="flex items-center justify-between gap-2 pt-0.5">
        <div class="flex items-center gap-1.5 text-[11px] text-slate-300 min-w-0">
          <FolderTree class="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span class="font-medium truncate">标签目录树</span>
          <span
            v-if="catalog.loaded"
            class="rounded bg-[#0F172A] border border-slate-700/60 px-1.5 py-0.2 font-mono text-[10px] text-slate-400 shrink-0"
          >
            {{ formattedCatalogCount }}
          </span>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors duration-150"
            :class="
              zhOnlyFilter
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700/60 bg-[#0F172A]/70 text-slate-400 hover:border-slate-500/80 hover:text-slate-200'
            "
            title="仅显示包含中文释义的词条"
            @click="zhOnlyFilter = !zhOnlyFilter"
          >
            <Languages class="h-3 w-3 shrink-0" />
            <span>仅中文</span>
          </button>

          <button
            type="button"
            :disabled="expandedFolderIds.size === 0"
            class="inline-flex items-center gap-1 rounded border border-slate-700/60 bg-[#0F172A]/70 px-1.5 py-0.5 text-[10px] text-slate-400 transition-colors duration-150 hover:border-slate-500/80 hover:text-slate-200 disabled:opacity-40"
            title="一键折叠全部目录"
            @click="collapseAllFolders"
          >
            <ChevronsDownUp class="h-3 w-3 shrink-0" />
            <span>全折</span>
          </button>
        </div>
      </div>
      </Transition>
    </div>

    <!-- Loading / Error States -->
    <div
      v-if="catalog.loading"
      class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-xs text-slate-400"
    >
      <Loader2 class="h-5 w-5 animate-spin text-emerald-400" />
      <span>正在加载离线 Danbooru 分区词库...</span>
    </div>

    <div
      v-else-if="catalog.error"
      class="m-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 flex items-start gap-2"
    >
      <AlertCircle class="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
      <div class="space-y-1">
        <p class="font-medium">词库加载失败</p>
        <p class="text-red-300/80">{{ catalog.error }}</p>
      </div>
    </div>

    <!-- Mode A / Mode B Animated Switch -->
    <Transition v-else name="pc-tab-swap" mode="out-in">
    <!-- Mode A: Global Bilingual Fuzzy Search Results -->
    <div v-if="isSearching" key="search-mode" class="flex-1 overflow-y-auto pc-scroll p-3 space-y-2">
      <div class="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
        <span>
          <template v-if="editor.searchResults.totalMatchedCount > editor.searchResults.items.length">
            显示前 <strong class="text-slate-200">{{ editor.searchResults.items.length }}</strong> / 共
            <strong class="text-slate-200">{{ editor.searchResults.totalMatchedCount.toLocaleString() }}</strong> 条
          </template>
          <template v-else>
            匹配 <strong class="text-slate-200">{{ editor.searchResults.items.length }}</strong> 条候选
          </template>
        </span>
        <span
          v-if="editor.searchResults.hiddenSelectedCount > 0"
          class="inline-flex items-center gap-1 text-slate-400"
        >
          <CheckCircle2 class="h-3 w-3 text-slate-400" />
          含 {{ editor.searchResults.hiddenSelectedCount }} 个已选（点击收回）
        </span>
      </div>

      <div
        v-if="editor.searchResults.items.length === 0"
        class="rounded-lg border border-dashed border-slate-700/80 bg-[#1B2336]/50 p-4 text-center text-xs text-slate-400 space-y-1.5"
      >
        <p>词典中未找到更多可添加词条。</p>
        <p class="text-[11px] text-slate-500">
          可直接按 <kbd class="rounded bg-slate-800 px-1 py-0.5 font-mono text-slate-300">Enter</kbd> 作为自定义 Tag 加入目标分区。
        </p>
      </div>

      <div v-else class="space-y-1.5">
        <button
          v-for="item in editor.searchResults.items"
          :key="`${item.entry.zoneHint}:${item.entry.tag}`"
          type="button"
          :disabled="item.state === 'conflicted_disabled'"
          :aria-disabled="item.state === 'conflicted_disabled' ? 'true' : undefined"
          :aria-pressed="item.state === 'selected_hidden' ? 'true' : 'false'"
          :title="
            item.state === 'conflicted_disabled'
              ? formatConflictTooltip(item.conflictReasons)
              : item.state === 'selected_hidden'
                ? `已选入「${getZoneLabel(item.targetZoneId)}」· 点击收回该词条`
                : `点击添加到「${getZoneLabel(item.targetZoneId)}」`
          "
          class="group w-full rounded-lg border px-2.5 py-2 text-left transition-all duration-150"
          :class="
            item.state === 'conflicted_disabled'
              ? 'border-red-500/65 bg-red-950/40 text-red-200 cursor-not-allowed'
              : item.state === 'selected_hidden'
                ? 'border-slate-700/65 bg-[#141B2D]/85 opacity-65 hover:opacity-100 hover:border-slate-500/80 hover:bg-[#1E293B]'
                : 'border-slate-700/60 bg-[#1B2336] hover:border-emerald-400/60 hover:bg-[#1E293B]'
          "
          @click="handlePickSearchResult(item, $event)"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  class="text-xs font-medium truncate"
                  :class="[
                    item.state === 'conflicted_disabled'
                      ? 'text-red-300 line-through'
                      : item.state === 'selected_hidden'
                        ? 'text-slate-400 group-hover:text-slate-200'
                        : 'text-slate-100',
                    !item.entry.zh ? 'font-mono' : '',
                  ]"
                >
                  {{ item.entry.zh || item.entry.tag }}
                </span>
                <span
                  class="rounded border px-1 py-0.2 text-[10px] shrink-0"
                  :class="
                    item.state === 'conflicted_disabled'
                      ? 'border-red-500/45 bg-red-500/12 text-red-300'
                      : item.state === 'selected_hidden'
                        ? 'border-slate-700 bg-slate-800/70 text-slate-400'
                        : getZoneAccent(
                            editor.profile.zones.find((z) => z.id === item.targetZoneId)?.accentToken,
                          ).badge
                  "
                >
                  {{ getZoneShortLabel(item.targetZoneId) }}
                </span>
                <span
                  v-if="item.entry.category !== 'general'"
                  class="rounded border border-slate-700/70 bg-[#0F172A]/80 px-1 py-0.2 text-[10px] text-slate-400 shrink-0"
                >
                  {{ getCategoryLabel(item.entry.category) }}
                </span>
              </div>
              <div
                class="mt-0.5 flex items-center gap-2 text-[11px] font-mono"
                :class="item.state === 'conflicted_disabled' ? 'text-red-400/80' : 'text-slate-400'"
              >
                <span class="truncate">{{ item.entry.tag }}</span>
                <span
                  v-if="item.entry.frequency"
                  class="inline-flex items-center gap-0.5 text-[10px] shrink-0"
                  :class="item.state === 'conflicted_disabled' ? 'text-red-400/70' : 'text-slate-500'"
                >
                  <Flame
                    class="h-2.5 w-2.5"
                    :class="item.state === 'conflicted_disabled' ? 'text-red-400/70' : 'text-amber-500/70'"
                  />
                  {{ formatFrequencyHeat(item.entry.frequency) }}
                </span>
              </div>
            </div>

            <div class="shrink-0">
              <Ban
                v-if="item.state === 'conflicted_disabled'"
                class="h-4 w-4 text-red-400"
              />
              <span
                v-else-if="item.state === 'selected_hidden'"
                class="inline-flex h-6 items-center gap-1 rounded-md border border-slate-700/70 bg-slate-800/70 px-1.5 text-[10px] text-slate-400 transition-colors group-hover:border-slate-500 group-hover:bg-slate-700/80 group-hover:text-slate-100"
              >
                <Check class="h-3 w-3 group-hover:hidden" />
                <Undo2 class="hidden h-3 w-3 group-hover:inline-block" />
                <span class="group-hover:hidden">已选</span>
                <span class="hidden group-hover:inline">收回</span>
              </span>
              <span
                v-else
                class="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-400 transition-colors group-hover:bg-emerald-500 group-hover:text-slate-950"
              >
                <Plus class="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          <p
            v-if="item.state === 'conflicted_disabled' && item.conflictReasons.length > 0"
            class="mt-1 flex items-center gap-1 text-[10px] text-red-300/90 truncate"
          >
            <Info class="h-3 w-3 shrink-0 text-red-400" />
            <span class="truncate">{{ formatShortConflict(item.conflictReasons) }}</span>
          </p>
        </button>
      </div>
    </div>

    <!-- Mode B: Collapsible File-Tree Tag Browser (Default All Collapsed) -->
    <div
      v-else
      key="tree-mode"
      class="flex-1 overflow-y-auto pc-scroll p-2.5 space-y-1.5"
      role="tree"
      aria-label="8 大分区树状标签目录"
    >
      <!-- Model-Specific Quick Tags Card (Anima / Pony / NovelAI / Flux / SD3.5 / SDXL / SD1.5) -->
      <section
        v-if="editor.profile.quickTagGroups && editor.profile.quickTagGroups.length > 0"
        :aria-label="`${editor.profile.shortName} 专属快捷词`"
        class="mb-2 rounded-xl border border-emerald-500/30 bg-[#161F34]/85 p-2.5 space-y-2"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              :class="getZoneAccent(editor.profile.accentToken).dot"
            />
            <span class="text-xs font-semibold text-slate-100 truncate">
              {{ editor.profile.shortName }} 专属快捷词
            </span>
          </div>
          <span class="rounded border border-slate-700/70 bg-[#0F172A]/80 px-1.5 py-0.2 font-mono text-[9px] text-slate-300 shrink-0">
            {{ editor.profile.dialectLabel }}
          </span>
        </div>

        <div
          v-for="group in editor.profile.quickTagGroups"
          :key="group.id"
          class="space-y-1"
        >
          <div class="text-[10px] font-medium text-slate-400">
            {{ group.label }}
          </div>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="q in group.items"
              :key="`${group.id}-${q.zoneId}-${q.raw}`"
              type="button"
              :aria-pressed="isQuickTagSelected(q) ? 'true' : 'false'"
              :title="
                isQuickTagSelected(q)
                  ? `已选中「${q.zh}」· 点击收回`
                  : `${q.raw}${q.desc ? ` · ${q.desc}` : ''} → 归入「${getZoneShortLabel(q.zoneId)}」`
              "
              class="group inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[11px] transition-colors"
              :class="
                isQuickTagSelected(q)
                  ? 'border-slate-700/60 bg-[#141B2D]/85 text-slate-400 opacity-65 hover:opacity-100 hover:border-slate-500 hover:text-slate-200'
                  : 'border-slate-700/70 bg-[#1E293B] text-slate-100 hover:border-emerald-400/70 hover:bg-[#273449]'
              "
              @click="handlePickQuickTag(q, $event)"
            >
              <template v-if="isQuickTagSelected(q)">
                <Check class="h-2.5 w-2.5 shrink-0 text-slate-400 group-hover:hidden" />
                <Undo2 class="hidden h-2.5 w-2.5 shrink-0 text-slate-200 group-hover:inline-block" />
              </template>
              <Plus v-else class="h-2.5 w-2.5 shrink-0 text-emerald-400" />
              <span class="font-medium truncate">{{ q.zh }}</span>
              <span
                v-if="q.raw.length <= 24"
                class="font-mono text-[10px] text-slate-400 truncate max-w-[115px]"
              >
                {{ q.raw }}
              </span>
            </button>
          </div>
        </div>
      </section>

      <CatalogTreeNode
        v-for="rootFolder in catalog.catalogTree"
        :key="rootFolder.id"
        :folder="rootFolder"
        :depth="0"
        :expanded-ids="expandedFolderIds"
        :zh-only="zhOnlyFilter"
        @toggle="toggleTreeFolder"
      />

      <!-- Dedicated 18+ NSFW Categorized Option Card -->
      <section
        aria-label="NSFW 18+ 专项分类卡片"
        class="mt-2.5 rounded-xl border transition-colors"
        :class="
          app.nsfwCardEnabled
            ? 'border-rose-500/40 bg-[#181426]/90'
            : 'border-slate-700/60 bg-[#161F34]/75'
        "
      >
        <!-- Locked / Unlocked State Transition -->
        <CollapseTransition mode="out-in" :enter-duration="220" :leave-duration="180">
          <div v-if="!app.nsfwCardEnabled" key="nsfw-locked">
            <div class="p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <Lock class="h-3.5 w-3.5 shrink-0 text-rose-400/85" />
                <span class="text-xs font-semibold text-slate-200 truncate">
                  NSFW 专项分类卡片
                </span>
                <span
                  class="rounded border border-rose-500/40 bg-rose-500/12 px-1 py-0.2 font-mono text-[9px] font-semibold text-rose-300 shrink-0"
                >
                  18+
                </span>
              </div>

              <button
                type="button"
                class="shrink-0 rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 hover:text-rose-100 transition-colors"
                @click="app.requestEnableNsfwCard()"
              >
                开启
              </button>
            </div>

            <p class="text-[10px] leading-relaxed text-slate-400">
              汇总分级审查、内衣泳装、裸露体态、神态姿势与私密场景 5 大类词条（共 {{ catalog.nsfwCatalogFolder.totalCount.toLocaleString() }} 条）。需确认年满 18 周岁后解锁。
            </p>
            </div>
          </div>

          <!-- Unlocked & Enabled State -->
          <div v-else key="nsfw-unlocked">
            <div class="p-2 space-y-2">
            <div class="flex items-center justify-between gap-1.5 px-0.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <ShieldAlert class="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span class="text-xs font-semibold text-rose-200 truncate">
                  NSFW 专项分类
                </span>
                <span
                  class="rounded border border-rose-500/40 bg-rose-500/15 px-1 py-0.2 font-mono text-[9px] text-rose-300 shrink-0"
                >
                  18+
                </span>
                <span class="font-mono text-[10px] text-slate-400 shrink-0">
                  {{ catalog.nsfwCatalogFolder.totalCount.toLocaleString() }}
                </span>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  class="inline-flex items-center gap-0.5 rounded border border-slate-700/70 bg-[#0F172A]/80 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-slate-500 hover:text-slate-100 transition-colors"
                  title="隐藏 NSFW 卡片"
                  @click="app.disableNsfwCard(false)"
                >
                  <EyeOff class="h-2.5 w-2.5" />
                  <span>隐藏</span>
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-0.5 rounded border border-rose-500/35 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/20 transition-colors"
                  title="关闭并清除 18+ 确认状态（下次需重新确认）"
                  @click="app.disableNsfwCard(true)"
                >
                  <Lock class="h-2.5 w-2.5" />
                  <span>重锁</span>
                </button>
              </div>
            </div>

            <p class="px-0.5 text-[10px] leading-relaxed text-slate-400">
              {{ catalog.nsfwCatalogFolder.summary }}
            </p>

            <div class="space-y-1">
              <CatalogTreeNode
                v-for="nsfwGroup in catalog.nsfwCatalogFolder.children"
                :key="nsfwGroup.id"
                :folder="nsfwGroup"
                :depth="1"
                :expanded-ids="expandedFolderIds"
                :zh-only="zhOnlyFilter"
                @toggle="toggleTreeFolder"
              />
            </div>
            </div>
          </div>
        </CollapseTransition>
      </section>

      <p class="pt-2 px-1 text-[10px] leading-relaxed text-slate-500">
        目录默认折叠以节省空间；点击任意分区展开「精选互斥词库」与「全量 12.9 万 Danbooru 分类目录」，或在顶部直接中英搜索。
      </p>
    </div>
    </Transition>
  </aside>
</template>
