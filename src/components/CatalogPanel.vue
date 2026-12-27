<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Search,
  X,
  Plus,
  Ban,
  CheckCircle2,
  CornerDownLeft,
  Flame,
  Info,
  Loader2,
  AlertCircle,
} from 'lucide-vue-next'
import type { ConflictReason, CuratedTagEntry, ZoneId } from '@/core'
import { useCatalogStore } from '@/stores/catalog'
import { useEditorStore } from '@/stores/editor'
import { formatFrequencyHeat, getZoneAccent } from '@/utils/zoneTheme'

const catalog = useCatalogStore()
const editor = useEditorStore()

const customTargetZone = ref<ZoneId>('quality')

// Keep custom add target aligned with active zone tab unless manually changed
const effectiveCustomZone = computed<ZoneId>({
  get: () => customTargetZone.value,
  set: (val) => {
    customTargetZone.value = val
  },
})

function selectZoneTab(zoneId: ZoneId) {
  editor.activeCatalogZoneId = zoneId
  customTargetZone.value = zoneId
}

const activeZoneDef = computed(() =>
  editor.profile.zones.find((z) => z.id === editor.activeCatalogZoneId),
)

const isSearching = computed(() => editor.searchQuery.trim().length > 0)

function getZoneLabel(zoneId: ZoneId): string {
  return editor.profile.zones.find((z) => z.id === zoneId)?.label ?? zoneId
}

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

function getZoneTokenCount(zoneId: ZoneId): number {
  return editor.doc.tracks[zoneId]?.items.length ?? 0
}

function formatConflictTooltip(reasons: ConflictReason[]): string {
  if (reasons.length === 0) return '与当前已选词条冲突'
  const lines = reasons.map((r) => {
    const label = r.zh ? `${r.zh} (${r.tag})` : r.tag
    if (r.reasonType === 'mutex') {
      return `同组互斥 [${r.mutexGroup ?? 'mutex'}]: ${label}`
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

function handlePickCurated(entry: CuratedTagEntry<ZoneId>) {
  editor.addCuratedEntry(entry)
}

function handlePickSearchResult(
  tag: string,
  zh: string,
  targetZone: ZoneId,
  disabled: boolean,
) {
  if (disabled) return
  editor.addTagToken(targetZone, { raw: tag, zh })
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
    <!-- Top: Global Bilingual Fuzzy Search + Custom Add -->
    <div class="shrink-0 border-b border-slate-700/50 p-3 space-y-2.5 bg-[#161F34]">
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
          placeholder="中英搜索词库 / 别名 / 自定义 Tag（回车添加）"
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

      <!-- Custom Tag Quick Add Row (visible while typing) -->
      <div
        v-if="isSearching"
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

      <!-- 8-Zone Quick Selector Grid (hidden during global search to maximize results area) -->
      <div v-else class="grid grid-cols-2 gap-1.5">
        <button
          v-for="zone in editor.profile.zones"
          :key="zone.id"
          type="button"
          class="group flex items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition-all duration-150"
          :class="
            editor.activeCatalogZoneId === zone.id
              ? getZoneAccent(zone.accentToken).activeTab
              : 'border-slate-700/60 bg-[#1B2336]/80 text-slate-300 hover:border-slate-500/80 hover:bg-[#1E293B] hover:text-slate-100'
          "
          @click="selectZoneTab(zone.id)"
        >
          <span class="flex items-center gap-1.5 min-w-0">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              :class="getZoneAccent(zone.accentToken).dot"
            />
            <span class="truncate font-medium">{{ getZoneShortLabel(zone.id) }}</span>
          </span>
          <span
            v-if="getZoneTokenCount(zone.id) > 0"
            class="rounded-full bg-[#0F172A]/80 px-1.5 py-0.2 font-mono text-[10px] text-slate-300 shrink-0"
          >
            {{ getZoneTokenCount(zone.id) }}
          </span>
        </button>
      </div>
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

    <!-- Mode A: Global Bilingual Fuzzy Search Results -->
    <div v-else-if="isSearching" class="flex-1 overflow-y-auto pc-scroll p-3 space-y-2">
      <div class="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
        <span>
          匹配 <strong class="text-slate-200">{{ editor.searchResults.items.length }}</strong> 条候选
        </span>
        <span
          v-if="editor.searchResults.hiddenSelectedCount > 0"
          class="inline-flex items-center gap-1 text-emerald-400/90"
        >
          <CheckCircle2 class="h-3 w-3" />
          已隐藏 {{ editor.searchResults.hiddenSelectedCount }} 个已选词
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
          :title="
            item.state === 'conflicted_disabled'
              ? formatConflictTooltip(item.conflictReasons)
              : `点击添加到「${getZoneLabel(item.targetZoneId)}」`
          "
          class="group w-full rounded-lg border px-2.5 py-2 text-left transition-all duration-150"
          :class="
            item.state === 'conflicted_disabled'
              ? 'border-dashed border-slate-700/70 bg-[#141B2D] opacity-50'
              : 'border-slate-700/60 bg-[#1B2336] hover:border-emerald-400/60 hover:bg-[#1E293B]'
          "
          @click="
            handlePickSearchResult(
              item.entry.tag,
              item.entry.zh,
              item.targetZoneId,
              item.state === 'conflicted_disabled',
            )
          "
        >
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  class="text-xs font-medium truncate"
                  :class="
                    item.state === 'conflicted_disabled'
                      ? 'text-slate-400 line-through'
                      : 'text-slate-100'
                  "
                >
                  {{ item.entry.zh }}
                </span>
                <span
                  class="rounded border px-1 py-0.2 text-[10px] shrink-0"
                  :class="
                    getZoneAccent(
                      editor.profile.zones.find((z) => z.id === item.targetZoneId)?.accentToken,
                    ).badge
                  "
                >
                  {{ getZoneShortLabel(item.targetZoneId) }}
                </span>
              </div>
              <div class="mt-0.5 flex items-center gap-2 text-[11px] font-mono text-slate-400">
                <span class="truncate">{{ item.entry.tag }}</span>
                <span
                  v-if="item.entry.frequency"
                  class="inline-flex items-center gap-0.5 text-[10px] text-slate-500 shrink-0"
                >
                  <Flame class="h-2.5 w-2.5 text-amber-500/70" />
                  {{ formatFrequencyHeat(item.entry.frequency) }}
                </span>
              </div>
            </div>

            <div class="shrink-0">
              <Ban
                v-if="item.state === 'conflicted_disabled'"
                class="h-4 w-4 text-amber-500/80"
              />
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
            class="mt-1 flex items-center gap-1 text-[10px] text-amber-400/90 truncate"
          >
            <Info class="h-3 w-3 shrink-0" />
            <span class="truncate">{{ formatShortConflict(item.conflictReasons) }}</span>
          </p>
        </button>
      </div>
    </div>

    <!-- Mode B: Curated Zone Subgroups Candidate Pool -->
    <div v-else class="flex-1 overflow-y-auto pc-scroll p-3 space-y-4">
      <!-- Active Zone Summary Header -->
      <div
        v-if="activeZoneDef"
        class="rounded-lg border border-slate-700/60 bg-[#1B2336]/90 p-2.5 space-y-1.5"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="h-2.5 w-2.5 rounded-full shrink-0"
              :class="getZoneAccent(activeZoneDef.accentToken).dot"
            />
            <h2 class="text-xs font-semibold text-slate-100 truncate">
              {{ activeZoneDef.label }}
            </h2>
          </div>
          <span class="font-mono text-[10px] text-slate-400 shrink-0">
            {{ activeZoneDef.labelEn }}
          </span>
        </div>
        <p class="text-[11px] leading-relaxed text-slate-400">
          {{ activeZoneDef.description }}
        </p>
        <div class="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-mono">
          <span class="text-emerald-400">
            可选 {{ editor.activeZoneCatalogSummary.available }}
          </span>
          <span class="text-slate-600">·</span>
          <span class="text-slate-400">
            已选隐藏 {{ editor.activeZoneCatalogSummary.hidden }}
          </span>
          <span v-if="editor.activeZoneCatalogSummary.conflicted > 0" class="text-slate-600">·</span>
          <span
            v-if="editor.activeZoneCatalogSummary.conflicted > 0"
            class="text-amber-400"
          >
            冲突禁选 {{ editor.activeZoneCatalogSummary.conflicted }}
          </span>
        </div>
      </div>

      <!-- Subgroups List -->
      <section
        v-for="group in editor.activeZoneSubGroups"
        :key="group.subGroupId"
        class="space-y-2"
      >
        <div class="flex items-center justify-between gap-2 px-0.5">
          <h3 class="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
            {{ group.subGroupLabel }}
          </h3>
          <div class="flex items-center gap-2 text-[10px] font-mono text-slate-500">
            <span v-if="group.hiddenCount > 0" class="text-emerald-400/80">
              已选 {{ group.hiddenCount }}
            </span>
            <span v-if="group.conflictedCount > 0" class="text-amber-400/85">
              锁定 {{ group.conflictedCount }}
            </span>
          </div>
        </div>

        <div
          v-if="group.visibleItems.length === 0"
          class="rounded-md border border-dashed border-slate-700/60 bg-[#0F172A]/40 px-2.5 py-2 text-[11px] text-slate-500"
        >
          本子组词条已全部选入右侧轨道（删除后将自动恢复显示）
        </div>

        <div v-else class="flex flex-wrap gap-1.5">
          <button
            v-for="item in group.visibleItems"
            :key="item.entry.id"
            type="button"
            :disabled="item.state === 'conflicted_disabled'"
            :title="
              item.state === 'conflicted_disabled'
                ? formatConflictTooltip(item.conflictReasons)
                : item.entry.desc
                  ? `${item.entry.tag} — ${item.entry.desc}`
                  : `点击添加 ${item.entry.tag}`
            "
            class="group relative inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left transition-all duration-150"
            :class="
              item.state === 'conflicted_disabled'
                ? 'border-dashed border-slate-700/70 bg-[#141B2D] text-slate-500 opacity-50'
                : `border-slate-700/70 bg-[#1E293B] text-slate-100 ${getZoneAccent(activeZoneDef?.accentToken).hoverBorder} hover:bg-[#273449]`
            "
            @click="handlePickCurated(item.entry)"
          >
            <Ban
              v-if="item.state === 'conflicted_disabled'"
              class="h-3 w-3 shrink-0 text-amber-500/80"
            />
            <Plus
              v-else
              class="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-emerald-400"
            />
            <span
              class="text-xs font-medium min-w-0 whitespace-nowrap truncate"
              :class="item.state === 'conflicted_disabled' ? 'line-through' : ''"
            >
              {{ item.entry.zh }}
            </span>
            <span class="font-mono text-[10px] text-slate-400 min-w-0 whitespace-nowrap truncate">
              {{ item.entry.tag }}
            </span>
          </button>
        </div>
      </section>
    </div>
  </aside>
</template>
